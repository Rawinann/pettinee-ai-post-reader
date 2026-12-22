import {randomBytes} from 'node:crypto';
import {checkReply} from '../lib/workflow-policy.mjs';
// Keep the content guards unchanged. Regenerate an opaque link identifier if
// its random characters accidentally resemble a medicine dose/contact detail.
export function trackedReplacement(post,guide,links,origin,randomToken=()=>randomBytes(9).toString('base64url')){
 for(let attempt=0;attempt<32;attempt++){
  const token=randomToken();if(!/^[A-Za-z0-9_-]{12}$/.test(token))throw Error('Invalid generated tracking token');
  const url=origin+'/g/'+token,draft=post.draft.split(guide.url).join(url);
  const candidate={...post,draft,replyMeta:{...post.replyMeta,links:[...links,{guideId:guide.id,url}]}};
  if(!checkReply(draft,candidate).length)return {token,url,draft};
 }
 throw Error('Unable to create a valid tracked reply');
}
