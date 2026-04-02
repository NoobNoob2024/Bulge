/**
 * Exec Approval Reply
 * 
 * @deprecated This file is a compatibility shim. Import from function/tanther instead.
 */

// Re-export from Function layer
export {
  buildExecApprovalFollowupPayload,
  buildExecApprovalPendingReplyPayload,
  buildExecApprovalUnavailableReplyPayload,
  getExecApprovalApproverDmNoticeText,
  getExecApprovalReplyMetadata,
  type ExecApprovalPendingReplyParams,
  type ExecApprovalReplyMetadata,
  type ExecApprovalUnavailableReason,
  type ExecApprovalUnavailableReplyParams,
} from "../function/tanther/surfaces/exec-approval-reply.js";
