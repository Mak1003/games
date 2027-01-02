// Ephemeral key pair for isolated tests only. No user credentials or Google traffic.
import {generateKeyPairSync,sign} from 'node:crypto';
export const clientId='123456789012-localfixture.apps.googleusercontent.com';
export const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
export const jwk={...publicKey.export({format:'jwk'}),kid:'local',alg:'RS256',use:'sig'};
export function token(nonce,overrides={}){
  const now=Math.floor(Date.now()/1000);
  const payload={iss:'https://accounts.google.com',aud:clientId,sub:'google-user-one',nonce,
    iat:now,exp:now+300,email:'private@example.invalid',name:'Private Name',...overrides};
  const body=[{alg:'RS256',kid:'local'},payload].map(item=>Buffer.from(JSON.stringify(item)).toString('base64url')).join('.');
  return body+'.'+sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url');
}
