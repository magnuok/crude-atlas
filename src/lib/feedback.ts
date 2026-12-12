/** Feedback goes to a plain e-mail address (Cloudflare Email Routing) – no form, no third-party service. */
export const CONTACT_EMAIL = 'contact@crudeatlas.app';

const mailto = (subject: string, body: string) =>
  `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

/** General feedback, with the current view so a problem can be reproduced (the user sees and can edit it). */
export const feedbackLink = () =>
  mailto('Crude Atlas feedback', `\n\n\n—\nView: ${location.href}\nBrowser: ${navigator.userAgent}`);

/** "Report a data error" for one feature on the map. */
export const dataErrorLink = (name: string, kind: string, id: string) =>
  mailto(
    `Data error: ${name}`,
    `What looks wrong (and a source, if you have one):\n\n\n—\n${kind}: ${name} (${id})\nView: ${location.href}`,
  );
