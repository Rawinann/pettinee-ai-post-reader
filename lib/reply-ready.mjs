import {replyQuestionErrors} from './workflow-policy.mjs';
export function hasGuideLink(post){
 const draft=typeof post?.draft==='string'?post.draft:'',guides=Array.isArray(post?.guides)?post.guides:[];
 const links=Array.isArray(post?.replyMeta?.links)?post.replyMeta.links:[];
 return guides.some(g=>typeof g?.url==='string'&&g.url.startsWith('https://')&&draft.includes(g.url))||links.some(l=>typeof l?.guideId==='string'&&typeof l.url==='string'&&l.url.startsWith('https://')&&draft.includes(l.url)&&guides.some(g=>g?.id===l.guideId));
}
export const isReadyReply=p=>['awaiting_review','approved','needs_review'].includes(p?.status)&&!replyQuestionErrors(p?.draft).length&&!p.safety?.urgent&&p.sourceMeta?.completeness!=='partial'&&!(Array.isArray(p.safety?.flags)?p.safety.flags:[]).some(f=>!['browser-source','intent-review'].includes(f?.code))&&hasGuideLink(p);
