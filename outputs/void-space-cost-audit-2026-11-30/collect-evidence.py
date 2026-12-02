import json, re, shutil
from pathlib import Path

out = Path(__file__).parent
date = '2026-11-30'
fxtext = Path('/tmp/void-fx.xml').read_text()
fx = {c: float(re.search(r"currency='" + c + r"' rate='([0-9.]+)'", fxtext)[1]) for c in ['USD','INR']}
fx['date'] = re.search(r"time='([^']+)'", fxtext)[1]
fx['usdINR'] = fx['INR']/fx['USD']
compute = Path('/tmp/void-gcp-compute.html').read_text()
rows = []
for m in re.finditer(r'e2-medium\\u003c/p\\u003e', compute):
    fragment = compute[m.start():m.start()+700]
    if 'Mumbai (asia-south1)' in fragment and '1 hour' in fragment:
        rows.append(fragment)
assert rows
gcpvm = float(re.search(r'\$([0-9.]+) / 1 hour', rows[0])[1])
disks = Path('/tmp/void-gcp-disks.html').read_text()
region = disks.find('Mumbai (asia-south1)",[')
matches = list(re.finditer(r'(?<!Hyperdisk )Balanced provisioned space\\u003c/p\\u003e', disks[:region]))
diskrow = disks[matches[-1].start():matches[-1].start()+220]
gcpdisk = float(re.search(r'\$([0-9.]+) / 1 gibibyte hour', diskrow)[1])
azvm = next(x for x in json.loads(Path('/tmp/void-azure-b2s.json').read_text())['Items'] if x['productName']=='Virtual Machines BS Series' and x['skuName']=='B2s')
azdisk = next(x for x in json.loads(Path('/tmp/void-azure-storage.json').read_text())['Items'] if x['productName']=='Standard SSD Managed Disks' and x['meterName']=='E6 LRS Disk')
azops = next(x for x in json.loads(Path('/tmp/void-azure-storage.json').read_text())['Items'] if x['productName']=='Standard SSD Managed Disks' and x['meterName']=='E6 LRS Disk Operations')
azip = next(x for x in json.loads(Path('/tmp/void-azure-network.json').read_text())['Items'] if x['meterName']=='Standard IPv4 Static Public IP')
rates = []
def rate(id, provider, meter, value, unit, url, note=''):
    rates.append(dict(id=id,provider=provider,meter=meter,rate=value,unit=unit,checked=date,url=url,note=note))
rp='https://railway.com/pricing'
rate('rail_ram','Railway','Service RAM',.00000386,'GB-second',rp,'Published rounded per-second rate; 730 hours = $10.14408/GB. Docs advertise $10/GB-month.')
rate('rail_cpu','Railway','Service CPU',.00000772,'vCPU-second',rp,'Average consumed CPU, not configured vCPU limit. Docs advertise $20/vCPU-month.')
rate('rail_volume','Railway','Volume and incremental backup bytes',.00000006,'GB-second',rp,'Published rounded rate; 730 hours = $0.15768/GB. Docs advertise $0.15/GB-month.')
rate('rail_egress','Railway','Service outbound traffic',.05,'GB',rp,'Includes backend downloads, service uploads to buckets and responses.')
rate('rail_bucket','Railway','Bucket storage',.015,'GB-month','https://docs.railway.com/storage-buckets/billing','Round storage up to whole GB-month. Direct bucket egress and S3 operations included.')
rate('rail_hobby','Railway','Hobby monthly minimum',5,'month','https://docs.railway.com/pricing/plans','Includes $5 resource usage; single developer workspace.')
rate('rail_pro','Railway','Pro monthly minimum',20,'month','https://docs.railway.com/pricing/plans','Includes $20 resource usage; unlimited workspace seats.')
rate('r2_storage','Cloudflare','R2 Standard storage',.015,'GB-month','https://developers.cloudflare.com/r2/pricing/','First 10 GB-month free, shared account allowance; free direct egress.')
rate('r2_a','Cloudflare','R2 Class A',4.5,'million operations','https://developers.cloudflare.com/r2/pricing/','First 1 million free; round chargeable usage to next billing unit.')
rate('r2_b','Cloudflare','R2 Class B',.36,'million operations','https://developers.cloudflare.com/r2/pricing/','First 10 million free; round chargeable usage to next billing unit.')
rate('lightsail','AWS Mumbai','Linux IPv4 bundle, 4 GB / 2 vCPU / 80 GB SSD',24,'month','https://aws.amazon.com/lightsail/pricing/','Mumbai transfer allowance is half advertised 4 TB: 2 TB. Burstable CPU, no HA.')
rate('lightsail_snapshot','AWS','Instance/disk snapshots',.05,'GB-month','https://aws.amazon.com/lightsail/pricing/','Optional retained snapshot bytes, additional to logical DB backup.')
rate('gcp_vm','GCP Mumbai','e2-medium, shared-core / 4 GiB',gcpvm,'hour','https://cloud.google.com/products/compute/pricing/general-purpose','Extracted regional default on-demand row; not 2 dedicated sustained cores.')
rate('gcp_disk','GCP Mumbai','Balanced persistent disk',gcpdisk,'GiB-hour','https://cloud.google.com/compute/disks-image-pricing','64 GiB provisioned boot/data disk.')
rate('gcp_ip','GCP','In-use external IPv4',.005,'hour','https://cloud.google.com/vpc/network-pricing','No NAT gateway; first-hour free allowance not deducted in comparison.')
rate('gcp_egress','GCP','Standard Tier outbound after allowance',.085,'GiB','https://cloud.google.com/vpc/network-pricing','First 200 GiB/month account-wide free. Configure Standard Tier explicitly.')
for id, row in [('azure_vm',azvm),('azure_disk',azdisk),('azure_ops',azops),('azure_ip',azip)]:
    rate(id,'Azure Central India',row['productName']+' / '+row['meterName'],row['retailPrice'],row['unitOfMeasure'],'https://prices.azure.com/api/retail/prices',f"meterId={row['meterId']}; region=centralindia; Consumption; currency=USD")
rate('azure_egress','Azure','India internet outbound after allowance',.12,'GB','https://azure.microsoft.com/en-us/pricing/details/bandwidth/','First 100 GB/month free. Carry forward 28-Nov regional paid-band rate; refresh before exceeding free band.')
rate('gpu24','Runpod','Serverless L4/A5000/3090/MIG24 class',.75,'billed worker hour','https://www.runpod.io/pricing','Published class rate; no throughput or stock guarantee.')
rate('gpu48','Runpod','Serverless L40/L40S/6000Ada/MIG48 PRO class',1.89,'billed worker hour','https://www.runpod.io/pricing','Model/VRAM fit and geography require qualification.')
rate('gpu_storage','Runpod','Standard network volume below 1 TB',.07,'GB-month','https://docs.runpod.io/storage/network-volumes','Persistent charge remains at zero running workers.')
rate('gpu_container','Runpod','Serverless container disk',.10,'GB-month','https://docs.runpod.io/serverless/pricing','Approximate published rate, 5-minute intervals.')
rate('stt','Sarvam','PAYG speech recognition',.49,'minute','https://docs.sarvam.ai/api/getting-started/pricing','INR, excludes GST, billed per second.')
rate('tts','Sarvam','PAYG Bulbul v3',3,'1000 characters','https://docs.sarvam.ai/api/getting-started/pricing','INR, excludes GST. Narration cached once per text/voice revision.')
rate('voice_pro','Sarvam','Pro monthly fee',9999,'month','https://docs.sarvam.ai/api/getting-started/pricing','INR; optional higher stream limits. Actual included credits must be applied once from account terms.')
data=dict(asOf=date,fx=fx,rates=rates,evidence=dict(gcpComputeRow=rows[0],gcpDiskRow=diskrow,azureVM=azvm,azureDisk=azdisk,azureOperations=azops,azureIPv4=azip))
(out/'verified-rates.json').write_text(json.dumps(data,indent=2))
for f in ['void-fx.xml','void-azure-b2s.json','void-azure-storage.json','void-azure-network.json']:
    shutil.copyfile('/tmp/'+f,out/f)
print(json.dumps(dict(gcpVM=gcpvm,gcpDiskPerHour=gcpdisk,fx=fx,azureVM=azvm['retailPrice']),indent=2))
