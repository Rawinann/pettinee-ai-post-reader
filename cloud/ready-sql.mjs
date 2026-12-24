import {REPEATED_QUESTION_PATTERN} from '../lib/workflow-policy.mjs';
// Keep membership and total counts in SQL so pagination never drops matching replies.
const guides="CASE WHEN jsonb_typeof(doc->'guides')='array' THEN doc->'guides' ELSE '[]'::jsonb END";
const links="CASE WHEN jsonb_typeof(doc#>'{replyMeta,links}')='array' THEN doc#>'{replyMeta,links}' ELSE '[]'::jsonb END";
export const READY_REPLY_SQL=`(status IN ('awaiting_review','approved','needs_review') AND coalesce(doc->>'draft','') !~ '${REPEATED_QUESTION_PATTERN}' AND (doc#>>'{safety,urgent}') IS DISTINCT FROM 'true' AND (doc#>>'{sourceMeta,completeness}') IS DISTINCT FROM 'partial' AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(doc#>'{safety,flags}')='array' THEN doc#>'{safety,flags}' ELSE '[]'::jsonb END) flag WHERE coalesce(flag->>'code','') NOT IN ('browser-source','intent-review')) AND (
 EXISTS (SELECT 1 FROM jsonb_array_elements(${guides}) g WHERE g->>'url' LIKE 'https://%' AND strpos(coalesce(doc->>'draft',''),g->>'url')>0)
 OR EXISTS (SELECT 1 FROM jsonb_array_elements(${links}) l WHERE l->>'url' LIKE 'https://%' AND strpos(coalesce(doc->>'draft',''),l->>'url')>0 AND EXISTS (SELECT 1 FROM jsonb_array_elements(${guides}) g WHERE g->>'id'=l->>'guideId'))))`;
