import {getDeployStore,getStore} from '@netlify/blobs';

export function roomStore(context) {
  const options={name:'pixelrush-rooms-v1',consistency:'strong'};
  return context.deploy.context==='production' ? getStore(options) : getDeployStore(options);
}
