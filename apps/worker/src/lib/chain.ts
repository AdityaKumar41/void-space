/**
 * Chain client for the licensing contract (SRS §3.9.2, §3.9.3).
 *
 * Wraps viem so the processors stay about business rules: this module knows how to sign a
 * `mintLicense` / `revokeLicense` transaction and how to read a licence back, and nothing
 * about assets or review.
 *
 * The signing key is the platform publisher account (Fuji-funded, supplied as
 * PLATFORM_SIGNER_SEED). It is only ever read here, never logged, and never sent to the API
 * process — minting is a worker responsibility.
 */
import { ASSET_LICENSE_REGISTRY_ABI } from '@void-space/types';
import {
  createPublicClient,
  decodeEventLog,
  createWalletClient,
  http,
  type Address,
  type Hash,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { avalancheFuji } from 'viem/chains';

/** The contract's `LicenseRecord` struct as returned by `getLicense`. */
export interface OnChainLicense {
  readonly assetId: string;
  readonly ipfsCid: string;
  readonly licenseTermsHash: `0x${string}`;
  readonly metadataCid?: string;
  readonly metadataSet?: boolean;
  readonly mintedAt: bigint;
  readonly revoked: boolean;
  readonly revokedReason: string;
}

/**
 * Whether an on-chain record is a **live licence** for this asset.
 *
 * Split out from the scan loop so the rule can be tested without an RPC endpoint, because the
 * rule is the load-bearing part. A revoked licence grants nothing: it is history. Treating one as
 * an existing licence makes a republish adopt the withdrawn token instead of minting, so the
 * asset returns to `published` against a licence the contract reports as invalid, and the new
 * content is never licensed at all.
 */
export function isLiveLicenceFor(record: OnChainLicense | null, assetId: string): boolean {
  if (!record) return false;
  if (record.assetId !== assetId) return false;
  return !record.revoked;
}

export interface MintParams {
  readonly assetId: string;
  readonly ipfsCid: string;
  readonly licenseTermsHash: `0x${string}`;
  /** §3.9.3 — defaults to the publisher when no external recipient was requested. */
  readonly recipient?: string | undefined;
}

export interface MintResult {
  readonly tokenId: bigint;
  readonly txHash: Hash;
  readonly blockNumber: bigint;
  readonly gasUsed: bigint;
  readonly recipient: Address;
}

export interface ChainClient {
  readonly contractAddress: Address;
  readonly publisher: Address;
  mint(params: MintParams): Promise<MintResult>;
  revoke(
    tokenId: bigint,
    reason: string,
  ): Promise<{ txHash: Hash; blockNumber: bigint; gasUsed: bigint }>;
  setMetadataCid(tokenId: bigint, cid: string): Promise<{ txHash: Hash }>;
  getLicense(tokenId: bigint): Promise<OnChainLicense | null>;
  totalMinted(): Promise<bigint>;
  /**
   * Finds a **valid** token for an asset id by scanning the most recent tokens.
   *
   * The chain is the only place that knows a mint succeeded, so a retry after a crash
   * between the transaction and the database write must ask it — otherwise the asset ends
   * up with two licence tokens, and a duplicate licence is worse than a slow one.
   *
   * Revoked tokens are skipped deliberately. A revoked licence is not a licence: it grants
   * nothing, and it is already recorded. Matching one here would make a republish adopt the
   * withdrawn token — the asset would go back to `published` against a licence the contract
   * reports as invalid, and the new content would never be minted. Minting a fresh token is
   * the whole point of republishing after a revocation.
   */
  findTokenForAsset(assetId: string, lookback?: number): Promise<bigint | null>;
}

export interface ChainClientOptions {
  readonly rpcUrl: string;
  readonly chainId?: number;
  readonly contractAddress: string;
  readonly privateKey: string;
}

const ABI = ASSET_LICENSE_REGISTRY_ABI as never;

export function createChainClient(options: ChainClientOptions): ChainClient {
  if (options.chainId !== undefined && options.chainId !== avalancheFuji.id) {
    throw new Error(
      `Unsupported chain id ${options.chainId}; the licensing worker requires Avalanche Fuji (${avalancheFuji.id})`,
    );
  }
  const account = privateKeyToAccount(
    (options.privateKey.startsWith('0x')
      ? options.privateKey
      : `0x${options.privateKey}`) as `0x${string}`,
  );
  const contractAddress = options.contractAddress as Address;

  const chain = avalancheFuji;
  const publicClient = createPublicClient({ chain, transport: http(options.rpcUrl) });
  const walletClient = createWalletClient({
    account,
    chain,
    transport: http(options.rpcUrl),
  });

  async function totalMinted(): Promise<bigint> {
    return (await publicClient.readContract({
      address: contractAddress,
      abi: ABI,
      functionName: 'totalMinted',
    })) as bigint;
  }

  return {
    contractAddress,
    publisher: account.address,

    async mint(params) {
      const recipient = (params.recipient ?? account.address) as Address;

      // `simulateContract` runs the call against current state first, so a revert (e.g. a
      // duplicate asset id) surfaces as a clear error instead of a burned transaction.
      const { request } = await publicClient.simulateContract({
        account,
        address: contractAddress,
        abi: ABI,
        functionName: 'mintLicense',
        // Contract order is (to, assetId, ipfsCid, licenseTermsHash) — the recipient comes
        // first. Passing the UUID asset id into `to` is how the worker surfaced this.
        args: [recipient, params.assetId, params.ipfsCid, params.licenseTermsHash],
      });

      const txHash = await walletClient.writeContract(request);
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });

      if (receipt.status !== 'success') {
        throw new Error(`mintLicense reverted in block ${receipt.blockNumber} (tx ${txHash})`);
      }

      // Decode this receipt, not the global counter: another publisher may mint
      // between our confirmation and a totalMinted read.
      const event = receipt.logs
        .flatMap((log) => {
          if (log.address.toLowerCase() !== contractAddress.toLowerCase()) return [];
          try {
            const decoded = decodeEventLog({
              abi: ASSET_LICENSE_REGISTRY_ABI,
              data: log.data,
              topics: log.topics,
            });
            return decoded.eventName === 'LicenseMinted' ? [decoded.args] : [];
          } catch {
            return [];
          }
        })
        .find((args) => args.assetId === params.assetId);
      if (!event)
        throw new Error(`Mint receipt ${txHash} contains no matching LicenseMinted event`);
      const tokenId = event.tokenId;

      return {
        tokenId,
        txHash,
        blockNumber: receipt.blockNumber,
        gasUsed: receipt.gasUsed,
        recipient,
      };
    },

    async revoke(tokenId, reason) {
      const { request } = await publicClient.simulateContract({
        account,
        address: contractAddress,
        abi: ABI,
        functionName: 'revokeLicense',
        args: [tokenId, reason],
      });

      const txHash = await walletClient.writeContract(request);
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      if (receipt.status !== 'success') {
        throw new Error(`revokeLicense reverted in block ${receipt.blockNumber} (tx ${txHash})`);
      }

      return { txHash, blockNumber: receipt.blockNumber, gasUsed: receipt.gasUsed };
    },

    async setMetadataCid(tokenId, cid) {
      const { request } = await publicClient.simulateContract({
        account,
        address: contractAddress,
        abi: ABI,
        functionName: 'setLicenseMetadataCid',
        args: [tokenId, cid],
      });
      const txHash = await walletClient.writeContract(request);
      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
      if (receipt.status !== 'success')
        throw new Error(`Licence metadata transaction reverted: ${txHash}`);
      return { txHash };
    },

    async getLicense(tokenId) {
      // RPC failures are not proof that a token is absent. Propagate them so a
      // retry never mints a duplicate after an interrupted lookup.
      return (await publicClient.readContract({
        address: contractAddress,
        abi: ABI,
        functionName: 'getLicense',
        args: [tokenId],
      })) as OnChainLicense;
    },

    totalMinted,

    async findTokenForAsset(assetId, lookback = 250) {
      const total = await totalMinted();
      if (total === 0n) return null;

      const oldest = total - BigInt(lookback) + 1n > 1n ? total - BigInt(lookback) + 1n : 1n;
      for (let tokenId = total; tokenId >= oldest; tokenId -= 1n) {
        const record = await this.getLicense(tokenId);
        if (isLiveLicenceFor(record, assetId)) return tokenId;
      }
      return null;
    },
  };
}
