import { beforeEach, expect, it, vi } from 'vitest';
import { encodeAbiParameters, encodeEventTopics, parseAbiParameters } from 'viem';
import { ASSET_LICENSE_REGISTRY_ABI } from '@void-space/types';
const mocked = vi.hoisted(() => ({
  simulate: vi.fn(),
  write: vi.fn(),
  receipt: vi.fn(),
  read: vi.fn(),
}));
vi.mock('viem', async (original) => ({
  ...(await original<typeof import('viem')>()),
  createPublicClient: () => ({
    simulateContract: mocked.simulate,
    waitForTransactionReceipt: mocked.receipt,
    readContract: mocked.read,
  }),
  createWalletClient: () => ({ writeContract: mocked.write }),
}));
import { createChainClient } from '../src/lib/chain';
const address = `0x${'1'.repeat(40)}` as const,
  txHash = `0x${'2'.repeat(64)}` as const;
const identity = 'lesson-release:release:generation';
const terms = `0x${'3'.repeat(64)}` as const;
const log = (assetId = identity, tokenId = 7n) => ({
  address,
  topics: encodeEventTopics({
    abi: ASSET_LICENSE_REGISTRY_ABI,
    eventName: 'LicenseMinted',
    args: { tokenId, approver: address },
  }),
  data: encodeAbiParameters(parseAbiParameters('string, string, string, uint64'), [
    assetId,
    'sha256:fingerprint',
    terms,
    1800000000n,
  ]),
});
const chain = () =>
  createChainClient({
    rpcUrl: 'http://localhost:8545',
    chainId: 43113,
    contractAddress: address,
    privateKey: '1'.repeat(64),
  });
beforeEach(() => {
  vi.clearAllMocks();
  mocked.simulate.mockResolvedValue({ request: {} });
  mocked.write.mockResolvedValue(txHash);
  mocked.read.mockResolvedValue(999n);
});
it('uses the matching mint event instead of a later global token counter', async () => {
  mocked.receipt.mockResolvedValue({
    status: 'success',
    blockNumber: 11n,
    gasUsed: 50n,
    logs: [log('different-asset', 6n), log()],
  });
  const result = await chain().mint({
    assetId: identity,
    ipfsCid: 'sha256:fingerprint',
    licenseTermsHash: terms,
  });
  expect(result.tokenId).toBe(7n);
  expect(mocked.read).not.toHaveBeenCalled();
});
it('does not accept a receipt without this release’s mint event', async () => {
  mocked.receipt.mockResolvedValue({
    status: 'success',
    blockNumber: 11n,
    gasUsed: 50n,
    logs: [log('other-asset')],
  });
  await expect(
    chain().mint({ assetId: identity, ipfsCid: 'sha256:fingerprint', licenseTermsHash: terms }),
  ).rejects.toThrow('no matching LicenseMinted');
});
it('rejects a reverted metadata transaction', async () => {
  mocked.receipt.mockResolvedValue({ status: 'reverted' });
  await expect(chain().setMetadataCid(7n, 'https://example.test/metadata')).rejects.toThrow(
    'metadata transaction reverted',
  );
});

it('propagates RPC read failures instead of treating an unknown chain state as no licence', async () => {
  mocked.read.mockRejectedValueOnce(new Error('RPC timeout'));
  await expect(chain().getLicense(7n)).rejects.toThrow('RPC timeout');
});
