import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {Workbook, SpreadsheetFile} from '@oai/artifact-tool';

const out = path.dirname(new URL(import.meta.url).pathname);
const data = JSON.parse(await fs.readFile(path.join(out,'verified-rates.json'),'utf8'));
const wb = Workbook.create();
const launch = wb.worksheets.add('Launch');
const alt = wb.worksheets.add('Alternatives');
const ai = wb.worksheets.add('AI and voice');
const src = wb.worksheets.add('Sources');
const rateRow = Object.fromEntries(data.rates.map((r,i)=>[r.id,i+6]));
const R=id=>`Sources!$D$${rateRow[id]}`;
const set=(s,cell,value)=>s.getRange(cell).values=[[value]];
const f=(s,cell,formula)=>{s.getRange(cell).formulas=[[formula]];s.getRange(cell).format.font.color=formula.includes('!')?'#237245':'#111827';};
const money='"$"#,##0.00;("$"#,##0.00);"–"';
function base(s,title,end=65){
  s.showGridLines=false;
  s.getRange(`A1:F${end}`).format.font={name:'Arial',size:11,color:'#182334'};
  s.getRange(`A1:F${end}`).format.rowHeight=23;
  s.getRange('A:A').format.columnWidth=47;
  s.getRange('B:B').format.columnWidth=18;
  s.getRange('C:C').format.columnWidth=18;
  s.getRange('D:D').format.columnWidth=18;
  s.getRange('E:E').format.columnWidth=18;
  s.getRange('F:F').format.columnWidth=61;
  set(s,'A2',title);s.getRange('A2:F2').format.font={size:16,bold:true};
  s.getRange('A3:F3').format.borders={bottom:{style:'thin',color:'#A8B5C5'}};
}
function head(s,row,labels){s.getRange(`A${row}`).write([labels]);s.getRange(`A${row}:${String.fromCharCode(64+labels.length)}${row}`).format={fill:'#283D55',font:{bold:true,color:'#FFFFFF'},rowHeight:27};}
function input(s,range){s.getRange(range).format.fill='#FFF3CD';s.getRange(range).format.font.color='#1757AD';}
function total(s,row){s.getRange(`A${row}:D${row}`).format.fill='#E6ECF3';s.getRange(`A${row}:D${row}`).format.font.bold=true;}

base(src,'Published tariffs and source evidence',40);
src.getRange('A:A').format.columnWidth=20;src.getRange('B:B').format.columnWidth=24;src.getRange('C:C').format.columnWidth=68;src.getRange('D:D').format.columnWidth=20;src.getRange('E:E').format.columnWidth=26;src.getRange('F:F').format.columnWidth=18;src.getRange('G:G').format.columnWidth=7;src.getRange('H:H').format.columnWidth=105;src.getRange('I:I').format.columnWidth=95;
set(src,'A4','Checked 30-Nov-2026. Rates below are published; workload inputs on other sheets are unmeasured.');
head(src,5,['ID','Provider / region','Meter','Rate','Billing unit','Checked']);
set(src,'H5','Official source');set(src,'I5','Metering notes');
src.getRange('A6:F33').values=data.rates.map(r=>[r.id,r.provider,r.meter,r.rate,r.unit,r.checked]);
src.getRange('H6:I33').values=data.rates.map(r=>[r.url,r.note]);
src.getRange('D6:D33').setNumberFormat('0.000000000');input(src,'D6:D33');
src.getRange('D8').setNumberFormat('0.00E+00');
src.getRange('H5:I33').format.font={name:'Arial',size:11};
set(src,'A36','ECB EUR/USD');set(src,'B36',data.fx.USD);set(src,'A37','ECB EUR/INR');set(src,'B37',data.fx.INR);set(src,'A38','USD/INR reference');f(src,'B38','=B37/B36');set(src,'D36',data.fx.date);set(src,'H36','https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml');
input(src,'B36:B37');src.freezePanes.freezeRows(5);

base(launch,'Void Space platform launch budget',65);
set(launch,'A4','Reference usage, not a measured bill or 100/200-user guarantee. AI and voice are separate.');
set(launch,'A6','Railway plan');set(launch,'B6','Pro');input(launch,'B6');launch.getRange('B6').dataValidation={rule:{type:'list',values:['Pro','Hobby']}};
set(launch,'A7','Comparison month, hours');set(launch,'B7',730);input(launch,'B7');
set(launch,'A8','Reference INR per USD');f(launch,'B8','=Sources!B38');launch.getRange('B8').setNumberFormat('0.000000');
head(launch,10,['Service','Avg RAM GB','Avg vCPU']);
launch.getRange('A11:C15').values=[['Next.js web',.5,.05],['Fastify API',.5,.05],['CPU worker',.25,.05],['PostgreSQL',.75,.04],['Redis queue',.25,.01]];
input(launch,'B11:C15');launch.getRange('B11:C16').setNumberFormat('0.00');
set(launch,'A16','Total consumption');f(launch,'B16','=SUM(B11:B15)');f(launch,'C16','=SUM(C11:C15)');
head(launch,18,['Storage and traffic','Quantity','Unit']);
launch.getRange('A19:C23').values=[['Volume bytes incl incremental snapshots',10,'average GB'],['All service outbound bytes',10,'GB/month'],['Assets retained in bucket',50,'GB-month'],['Logical DB backups retained in bucket',10,'GB-month'],['All retained object bytes',null,'GB-month']];
input(launch,'B19:B22');f(launch,'B23','=SUM(B21:B22)');
head(launch,25,['Bill component','USD/month']);
const build=[['RAM',`=B16*B7*3600*${R('rail_ram')}`],['CPU',`=C16*B7*3600*${R('rail_cpu')}`],['Volumes and incremental backups',`=B19*B7*3600*${R('rail_volume')}`],['Service egress',`=B20*${R('rail_egress')}`],['Railway bucket storage',`=ROUNDUP(B23,0)*${R('rail_bucket')}`],['Total resource usage','=SUM(B26:B30)'],['Included-usage minimum',`=IF(B6="Pro",${R('rail_pro')},${R('rail_hobby')})`],['Platform bill','=MAX(B31,B32)'],['Platform bill, INR reference','=B33*B8']];
build.forEach(([label,formula],i)=>{set(launch,`A${i+26}`,label);f(launch,`B${i+26}`,formula);});
launch.getRange('B26:B33').setNumberFormat(money);launch.getRange('B34').setNumberFormat('"₹"#,##0.00');total(launch,33);
set(launch,'F26','730 h uses displayed rounded per-second rates.');
set(launch,'F27','CPU is consumed average, not configured limit.');
set(launch,'F28','Volumes and snapshot bytes must be measured.');
set(launch,'F29','Includes backend uploads and proxied downloads.');
set(launch,'F30','Direct bucket downloads and operations included.');
set(launch,'F32','Included credits: use MAX, do not add the plan twice.');
set(launch,'A36','Same inputs, advertised monthly equivalents');f(launch,'B36','=B16*10+C16*20+B19*0.15+B20*Sources!D9+ROUNDUP(B23,0)*Sources!D10');launch.getRange('B36').setNumberFormat(money);
set(launch,'A37','Difference from rounded seconds card');f(launch,'B37','=B33-MAX(B32,B36)');launch.getRange('B37').setNumberFormat(money);
set(launch,'A40','Before treating this as a forecast');
set(launch,'A42','Replace yellow inputs with metered averages and retained bytes.');
set(launch,'A43','Run representative 100/200-session tests and record release, region and results.');
set(launch,'A44','Separate Railway API/worker services require durable upload staging first.');
set(launch,'A45','Direct private download savings require an authorization-preserving implementation.');
set(launch,'A46','No always-on staging, HA, paid WAF, domain, email, labour, AI or tax is in this platform subtotal.');
set(launch,'A47','A hard spending cap can suspend services. It does not preserve availability.');
set(launch,'A49','Published prices checked 30-Nov-2026. Account meters and invoice FX decide actual charges.');

base(alt,'Small cloud alternatives, platform only',40);
set(alt,'A4','VM alternatives colocate the five services on one 4 GB/GiB host with self-operated PostgreSQL.');
set(alt,'A5','R2 includes 50 GB assets and 10 GB logical backups. No managed DB, failover or staging VM.');
head(alt,7,['Option','Compute','Disk / IPv4','Other usage','Storage','Total USD']);
set(alt,'A8','Railway Pro reference');f(alt,'B8','=SUM(Launch!B26:B27)');f(alt,'C8','=Launch!B28');f(alt,'D8','=Launch!B29');f(alt,'E8','=Launch!B30');f(alt,'F8','=Launch!B33');
set(alt,'A9','AWS Lightsail Mumbai');f(alt,'B9',`=${R('lightsail')}`);set(alt,'C9',0);set(alt,'D9',0);
set(alt,'A10','GCP e2-medium Mumbai');f(alt,'B10',`=Launch!B7*${R('gcp_vm')}`);f(alt,'C10',`=B16*Launch!B7*${R('gcp_disk')}+Launch!B7*${R('gcp_ip')}`);f(alt,'D10',`=MAX(0,B17-B18)*${R('gcp_egress')}`);
set(alt,'A11','Azure B2s Central India');f(alt,'B11',`=Launch!B7*${R('azure_vm')}`);f(alt,'C11',`=${R('azure_disk')}+Launch!B7*${R('azure_ip')}`);f(alt,'D11',`=B19/10000*${R('azure_ops')}+MAX(0,B17-B20)*${R('azure_egress')}`);
for(let row=9;row<=11;row++){f(alt,`E${row}`,`=MAX(0,ROUNDUP(Launch!B23,0)-B21)*${R('r2_storage')}+ROUNDUP(MAX(0,B22-1000000)/1000000,0)*${R('r2_a')}+ROUNDUP(MAX(0,B23-10000000)/1000000,0)*${R('r2_b')}`);f(alt,`F${row}`,`=SUM(B${row}:E${row})`);}
alt.getRange('B8:F11').setNumberFormat(money);alt.getRange('A8:F11').format.rowHeight=28;alt.getRange('F:F').format.columnWidth=18;
head(alt,15,['Comparison inputs','Quantity','Unit']);
alt.getRange('A16:C23').values=[['GCP provisioned balanced disk',64,'GiB'],['VM outbound traffic',10,'GB/GiB'],['Remaining GCP Standard allowance',200,'GiB'],['Azure SSD operations',1000000,'operations'],['Remaining Azure outbound allowance',100,'GB'],['Remaining R2 storage allowance',10,'GB-month'],['R2 Class A monthly requests',10000,'operations'],['R2 Class B monthly requests',1000000,'operations']];input(alt,'B16:B23');
set(alt,'A25','Allowances shared across accounts. Change remaining allowances if already consumed.');
set(alt,'A26','VM outbound quantities include backup uploads to R2. Configure GCP Standard Tier explicitly.');
set(alt,'A27','Lightsail Mumbai includes 2 TB, half the displayed 4 TB bundle transfer allowance.');
set(alt,'A28','GCP shared cores and Lightsail/Azure burst credits are not sustained CPU equivalence.');
set(alt,'A29','R2 S3 compatibility, range, multipart and checksums require qualification.');
set(alt,'A30','Azure uses 64 GiB E6, single attachment; disk operations are not free.');
set(alt,'A31','Default: daily logical backups. No point-in-time recovery or VM snapshots included.');
set(alt,'A32','Optional 20 GB Lightsail snapshot storage');f(alt,'B32',`=20*${R('lightsail_snapshot')}`);alt.getRange('B32').setNumberFormat(money);
set(alt,'A34','Azure paid egress tariff carried from 28-Nov, not used inside remaining free allowance.');

base(ai,'AI and voice are separate usage budgets',55);
ai.getRange('B:B').format.columnWidth=25;
set(ai,'A4','Blank usage means unmeasured. The all-in result stays unavailable until quantities are entered.');
head(ai,6,['Self-hosted inference inputs','Measured quantity','Unit']);
ai.getRange('A7:C11').values=[['24 GB serverless worker time',null,'billed hours'],['48 GB serverless worker time',null,'billed hours'],['Persistent model network volume',null,'GB-month'],['Container disk time-weighted usage',null,'GB-month'],['Additional inference transfer / services',null,'USD/month']];input(ai,'B7:B11');
set(ai,'A13','AI compute and storage, USD');f(ai,'B13',`=IF(COUNT(B7:B11)<5,"Usage required",B7*${R('gpu24')}+B8*${R('gpu48')}+B9*${R('gpu_storage')}+B10*${R('gpu_container')}+B11)`);ai.getRange('B13').setNumberFormat(money);
head(ai,16,['Sarvam PAYG inputs','Measured quantity','Unit']);
ai.getRange('A17:C18').values=[['Speech recognition',null,'minutes'],['New Bulbul v3 speech',null,'characters']];input(ai,'B17:B18');
set(ai,'A20','PAYG speech, INR before GST');f(ai,'B20',`=IF(COUNT(B17:B18)<2,"Usage required",B17*${R('stt')}+B18/1000*${R('tts')})`);ai.getRange('B20').setNumberFormat('"₹"#,##0.00');
set(ai,'A22','Platform + entered AI + PAYG voice, USD');f(ai,'B22','=IF(OR(COUNT(B7:B11)<5,COUNT(B17:B18)<2),"Usage required",Launch!B33+B13+B20/Launch!B8)');ai.getRange('B22').setNumberFormat(money);total(ai,22);
set(ai,'A24','Selected invoice tax sensitivity');set(ai,'B24',0);input(ai,'B24');ai.getRange('B24').setNumberFormat('0.0%');
set(ai,'A25','After selected tax sensitivity, USD');f(ai,'B25','=IF(ISNUMBER(B22),B22*(1+B24),"Usage required")');ai.getRange('B25').setNumberFormat(money);
set(ai,'A28','Tax field is editable, not a conclusion that invoices are tax-free.');
set(ai,'A29','Domain, email, paid support and labour remain excluded from these totals.');
set(ai,'A31','Illustrations, not demand forecasts');
set(ai,'A33','10 billed hours on 24 GB class, compute only');f(ai,'B33',`=10*${R('gpu24')}`);
set(ai,'A34','730 billed hours on 24 GB class, compute only');f(ai,'B34',`=730*${R('gpu24')}`);ai.getRange('B33:B34').setNumberFormat(money);
set(ai,'A35','1,000 STT minutes + 100,000 TTS characters');f(ai,'B35',`=1000*${R('stt')}+100000/1000*${R('tts')}`);ai.getRange('B35').setNumberFormat('"₹"#,##0.00');
set(ai,'A38','Billed inference includes startup, execution and idle timeout; min workers can be zero.');
set(ai,'A39','Low-latency tutoring can need warm workers. Do not multiply jobs by invented GPU seconds.');
set(ai,'A40','Model VRAM fit, language quality, throughput and regional availability are not verified here.');
set(ai,'A41','PAYG STT WebSockets: 20 concurrent streams. 100 live voice sessions needs a separate design.');
set(ai,'A42','Optional Sarvam Pro fee: ₹9,999. Apply actual bonus credits once; not a launch default.');
set(ai,'A43','Store lesson narration once per revision; repeated views should reuse the saved audio.');
set(ai,'A44','Fuji testnet remains launch scope. Mainnet gas and paid RPC are separately sized.');
set(ai,'A45','Commercial audio: normal credit usage can qualify; no automatic paid production tier.');

// Key checks use an independent arithmetic calculation and exercise the editable minimum.
await wb.recalculate();
const rate = id=>data.rates.find(x=>x.id===id).rate;
const expected=2.25*730*3600*rate('rail_ram')+.2*730*3600*rate('rail_cpu')+10*730*3600*rate('rail_volume')+10*.05+60*.015;
const actual=launch.getRange('B33').values[0][0];
assert.ok(Math.abs(actual-expected)<1e-8,`Railway mismatch ${actual} / ${expected}`);
assert.equal(ai.getRange('B22').values[0][0],'Usage required');
const originalRAM=launch.getRange('B11:C15').values;
launch.getRange('B11:C15').values=originalRAM.map(()=>[0,0]);launch.getRange('B19:B22').values=[[0],[0],[0],[0]];
await wb.recalculate();assert.equal(launch.getRange('B33').values[0][0],20);
set(launch,'B6','Hobby');await wb.recalculate();assert.equal(launch.getRange('B33').values[0][0],5);
set(launch,'B6','Pro');launch.getRange('B11:C15').values=originalRAM;launch.getRange('B19:B22').values=[[10],[10],[50],[10]];
ai.getRange('B7:B11').values=[[10],[0],[100],[0],[0]];ai.getRange('B17:B18').values=[[1000],[100000]];
await wb.recalculate();assert.ok(Math.abs(ai.getRange('B13').values[0][0]-14.5)<1e-8);assert.equal(ai.getRange('B20').values[0][0],790);
ai.getRange('B7:B11').clear({applyTo:'contents'});ai.getRange('B17:B18').clear({applyTo:'contents'});
await wb.recalculate();
const summary={platformUSD:launch.getRange('B33').values[0][0],platformINR:launch.getRange('B34').values[0][0],monthlyEquivalent:launch.getRange('B36').values[0][0],alternatives:alt.getRange('A8:F11').values,allIn:ai.getRange('B22').values[0][0],checks:['reference arithmetic','Pro minimum without double charge','Hobby minimum','unknown AI remains unknown','entered AI usage','voice arithmetic'],formulaErrors:[]};
for(const s of [launch,alt,ai,src]) for(const row of s.getUsedRange().values) for(const value of row) if(typeof value==='string'&&/^#(REF!|DIV\/0!|VALUE!|NAME\?|NUM!|N\/A)/.test(value)) summary.formulaErrors.push(value);
assert.equal(summary.formulaErrors.length,0);
await fs.writeFile(path.join(out,'calculation-checks.json'),JSON.stringify(summary,null,2));
await (await SpreadsheetFile.exportXlsx(wb)).save(path.join(out,'void-space-deployment-costs-revised.xlsx'));
for(const [s,range,file] of [[launch,'A2:F37','launch-preview.png'],[alt,'A2:F23','alternatives-preview.png'],[ai,'A2:F35','ai-voice-preview.png'],[src,'A2:F16','sources-preview.png']]){
 const png=await wb.render({sheetName:s.name,range,scale:1.5,format:'png'});await fs.writeFile(path.join(out,file),new Uint8Array(await png.arrayBuffer()));
}
console.log(JSON.stringify(summary,null,2));
