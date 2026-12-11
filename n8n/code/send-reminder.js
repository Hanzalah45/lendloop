// n8n Code node: "Send reminder"
// Logged mock delivery, one item per overdue loan. A failure on one borrower is recorded
// as "failed" for that loan and does not stop reminders to everyone else.
return $input.all().map((item) => {
  const r = item.json;
  let status = "sent";
  let detail;
  try {
    if (!r.borrowerEmail) throw new Error("missing borrower email");
    const days = r.daysOverdue === 1 ? "1 day" : r.daysOverdue + " days";
    const text =
      "Hi " +
      r.borrowerFirstName +
      ", the " +
      r.toolName +
      " was due back on " +
      r.endDate +
      " (" +
      days +
      " ago). Please return it or message the owner on LendLoop.";
    console.log("[lendloop] reminder", r.loanId, "->", r.borrowerEmail, "|", text);
  } catch (err) {
    status = "failed";
    detail = String(err && err.message ? err.message : err);
  }
  return {
    json: {
      body: {
        loanId: r.loanId,
        reminderDate: r.reminderDate,
        status,
        ...(detail ? { detail } : {}),
      },
    },
  };
});
