import {getDatabase} from '@netlify/database';
import {handleRoom} from '../../server/rooms.mjs';

// Reuse the pool between calls on a warm function instance.
let pool;
export default request=>handleRoom(request,()=>pool??=getDatabase().pool);

export const config={
  path:'/api/rooms',
  rateLimit:{action:'rate_limit',aggregateBy:'ip',windowSize:60,windowLimit:120}
};
