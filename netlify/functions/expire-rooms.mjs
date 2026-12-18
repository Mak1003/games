import {roomStore} from '../../server/store.mjs';
import {expire} from '../../server/snapshots.mjs';

export default async (_request,context)=>{
  await expire(roomStore(context));
  return new Response(null,{status:204});
};
export const config={schedule:'17 3 * * *'};
