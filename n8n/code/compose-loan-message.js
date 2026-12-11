// n8n Code node: "Deliver notification"
// Builds the message for the recipient and delivers it. Delivery is a logged mock so the
// project runs without an email provider. To send real email, put a Send Email (or Slack,
// Discord) node after this one and map `to`, `subject` and `text`.
const e = $input.first().json;

const range = e.startDate === e.endDate ? e.startDate : e.startDate + " to " + e.endDate;
const TEMPLATES = {
  "loan.requested": {
    subject: e.otherPartyFirstName + " wants to borrow your " + e.toolName,
    text:
      "Hi " +
      e.recipientFirstName +
      ", " +
      e.otherPartyFirstName +
      " asked to borrow your " +
      e.toolName +
      " for " +
      range +
      ". Open LendLoop to approve or decline.",
  },
  "loan.approved": {
    subject: "Your request for the " + e.toolName + " was approved",
    text:
      "Hi " +
      e.recipientFirstName +
      ", " +
      e.otherPartyFirstName +
      " approved your request for the " +
      e.toolName +
      " (" +
      range +
      ").",
  },
  "loan.declined": {
    subject: "Your request for the " + e.toolName + " was declined",
    text:
      "Hi " +
      e.recipientFirstName +
      ", your request for the " +
      e.toolName +
      " (" +
      range +
      ") was declined. Other tools are waiting on LendLoop.",
  },
  "loan.returned": {
    subject: "Thanks for returning the " + e.toolName,
    text:
      "Hi " +
      e.recipientFirstName +
      ", " +
      e.otherPartyFirstName +
      " marked the " +
      e.toolName +
      " as returned. Thanks for borrowing responsibly.",
  },
};

const message = TEMPLATES[e.event];
if (!message) throw new Error("Unknown loan event: " + e.event);

console.log("[lendloop] notify", e.idempotencyKey, "->", e.recipientEmail, "|", message.subject);

return [
  {
    json: {
      delivered: true,
      channel: "log",
      idempotencyKey: e.idempotencyKey,
      to: e.recipientEmail,
      subject: message.subject,
      text: message.text,
    },
  },
];
