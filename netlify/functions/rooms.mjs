import {roomStore} from '../../server/store.mjs';
import {handleRoom} from '../../server/rooms.mjs';

export default (request,context)=>handleRoom(request,()=>roomStore(context));

export const config={
  path:'/api/rooms',
  rateLimit:{action:'rate_limit',aggregateBy:['ip'],windowSize:60,windowLimit:120}
};
