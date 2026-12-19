// Support tickets: a notice to Everything Valuable when one comes in, a confirmation to the person,
// and admin replies that go out by email and stay on the ticket as a conversation.

import { deliver, SITE } from './mailer.js';

export const EV_INBOX = 'info@everythingvaluable.com';
const CATEGORY = {
  bidding_issue: 'Bidding', prisometer_issue: 'PRI$OMETER', payment_issue: 'Payment', invoice_issue: 'Invoice',
  shipping_pickup: 'Shipping or pickup', dispute: 'Dispute', seller_application: 'Seller application',
  login_access: 'Sign-in', technical: 'Technical problem', other: 'Other',
};
export const categoryLabel = (c) => CATEGORY[c] || 'Other';
const ref = (t) => `#${String(t.id).slice(-6).toUpperCase()}`;

export async function ticketCreated(db, t) {
  const who = t.user_name ? `${t.user_name} (${t.user_email})` : t.user_email || 'Someone';
  await deliver(db, {
    to: EV_INBOX, kind: 'ticket_new', reply_to: t.user_email || undefined,
    subject: `Support ${ref(t)}: ${categoryLabel(t.category)}: ${t.subject}`,
    body: `${who} wrote:\n\n${t.description || ''}\n\n${t.related_item_id ? `About lot: ${SITE}/item/${t.related_item_id}\n\n` : ''}Answer it in Admin › Support Tickets: ${SITE}/admin/${t.category === 'dispute' ? 'disputes' : 'support'}`,
  }, t.user_email || 'system');
  if (t.user_email) {
    await deliver(db, {
      to: t.user_email, kind: 'ticket_received',
      subject: `We got your message: ${t.subject}`,
      body: `Thanks for writing to Everything Valuable. Your message (${ref(t)}) is with our team, and we'll reply by email, usually within one business day.\n\nWhat you sent:\n${t.description || ''}`,
    }, t.user_email);
  }
}

// An admin answers, changes the status or priority, or adds a private note
export async function ticketUpdate(db, s, admin, { id, reply, status, priority, note }) {
  const t = await s.get('SupportTicket', id);
  if (!t) return { error: 'Ticket not found.' };
  const now = new Date().toISOString();
  const thread = Array.isArray(t.thread) ? [...t.thread] : [];
  const patch = {};
  if (reply && String(reply).trim()) {
    if (!t.user_email) return { error: 'This ticket has no email address to reply to.' };
    const text = String(reply).trim().slice(0, 10000);
    const r = await deliver(db, {
      to: t.user_email, kind: 'ticket_reply', reply_to: EV_INBOX,
      subject: `Re: ${t.subject} (${ref(t)})`,
      body: `${text}\n\nEverything Valuable support`,
    }, admin.email);
    thread.push({ from: 'ev', by: admin.email, text, at: now, emailed: !!r.sent });
    patch.admin_reply = text;
    patch.replied_at = now;
    if (!status) patch.status = 'waiting_on_user';
  }
  if (note && String(note).trim()) thread.push({ from: 'note', by: admin.email, text: String(note).trim().slice(0, 10000), at: now });
  if (status) patch.status = status;
  if (priority) patch.priority = priority;
  if (['resolved', 'closed'].includes(patch.status)) patch.resolved_at = now;
  patch.thread = thread;
  patch.assigned_to = t.assigned_to || admin.email;
  return { ticket: await s.update('SupportTicket', id, patch) };
}
