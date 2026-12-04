import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {describe,it,expect} from 'vitest';
import {withTenant,demoId,readLearningFile,deleteLearningFile} from '@void-space/db';
import {lessonTemplate} from '@void-space/types';
import {exportLessonPlanTask} from '../src/learning/lesson-plans';
const tenant=demoId('tenant:aurora');
describe('immutable export crash recovery',()=>{
 it.each(['pdf','pptx'] as const)('reuses an existing %s after a lost database acknowledgement',async format=>{
  const id=randomUUID();let path='';
  const owner=await withTenant(tenant,db=>db.user.findFirstOrThrow({where:{email:'creator@aurora.dev'}}));
  const def=lessonTemplate({topic:'Export recovery fixture',audience:'Adults',durationMinutes:30,instructions:'',sourceIds:[]});
  const plan=await withTenant(tenant,db=>db.lessonPlan.create({data:{tenantId:tenant,ownerId:owner.id,title:def.title,definition:def as any}}));
  const release=await withTenant(tenant,db=>db.lessonPlanRelease.create({data:{tenantId:tenant,ownerId:owner.id,planId:plan.id,revision:0,definition:def as any,sourceExcerpts:[],reviewed:true}}));
  const staging=process.env.STAGING_DIR??'.staging';const input={releaseId:release.id,releaseTenantId:tenant,format,audience:'teacher',progress:null};
  try{
   const first=await exportLessonPlanTask(tenant,id,owner.id,input,staging);path=first.path;const bytes=await readLearningFile(path,staging);
   await sleep(30);
   const again=await exportLessonPlanTask(tenant,id,owner.id,input,staging);expect(again).toEqual(first);expect(await readLearningFile(path,staging)).toEqual(bytes);
   await expect(exportLessonPlanTask(tenant,id,randomUUID(),input,staging)).rejects.toThrow('ownership');
  }finally{if(path)await deleteLearningFile(path,staging);await withTenant(tenant,db=>db.lessonPlan.delete({where:{id:plan.id}}));}
 });
});
