import React from "react";

const EMAIL = "info@everythingvaluable.com";
const UPDATED = "December 19, 2026";

const SECTIONS = [
  {
    title: "Who we are",
    body: [
      `Everything Valuable runs the marketplace at everythingvaluable.com, where independent sellers list art, antiques, jewelry and design. This policy explains what we collect, why, and what you can ask us to do with it. Questions go to ${EMAIL}.`,
    ],
  },
  {
    title: "What we collect",
    list: [
      "Your account: name, email address and password. We store the password only in scrambled (hashed) form, never as you typed it.",
      "Details you add: phone number, address, and for sellers the business profile, pickup and shipping options and terms of sale.",
      "Your card on file: we keep the card label and the last four digits so you can recognize it. We do not keep full card numbers. When card payments are switched on, card details will go straight to our payment processor.",
      "What you do on the site: bids, Make It Mine purchases, offers, saved items, price alerts, messages to sellers, and each time you agree to the buying rules and a seller's terms (with the date and time).",
      "For sellers: item photos and descriptions, prices you set, and invoices. If you fill an item from a screenshot, the image is read once to fill the form and is not stored.",
      "Basic technical data: your IP address and browser type, which our hosting provider records to keep the site running and secure.",
    ],
  },
  {
    title: "Cookies",
    body: [
      "We use one cookie to keep you signed in. Your browser may also remember small settings, such as your theme. We do not use advertising cookies or third-party tracking.",
    ],
  },
  {
    title: "How we use it",
    list: [
      "To run the marketplace: show items, take bids, complete purchases and send invoices.",
      "To charge the buyer's service fee when you win, and to credit half of it on the seller's invoice.",
      "To let buyers and sellers reach each other about an item.",
      "To keep the site secure, prevent fraud and fix problems.",
      "To meet legal, tax and accounting requirements.",
    ],
  },
  {
    title: "Who we share it with",
    list: [
      "The seller: when you win an item, buy with Make It Mine or make an offer, that seller gets your name and contact details so they can invoice you and arrange pickup or shipping. Sellers handle their own payments and follow their own terms.",
      "Service providers who run the site for us: Cloudflare (hosting, database and image processing) and, once connected, our payment and email providers. They may use your information only to provide that service.",
      "Authorities, when the law requires it or to protect people from fraud or harm.",
    ],
    after: "We do not sell your personal information.",
  },
  {
    title: "How long we keep it",
    body: [
      "We keep your account while it is open. Records of sales, fees and invoices are kept as long as tax and accounting rules require, even after an account closes.",
    ],
  },
  {
    title: "Your choices",
    body: [
      `You can see and change most of your details in your account. To get a copy of your information, correct it, or close your account and delete it, email ${EMAIL}. We will reply within 30 days.`,
    ],
  },
  {
    title: "Children",
    body: ["Everything Valuable is for adults. You must be 18 or older to bid, buy or sell."],
  },
  {
    title: "Changes",
    body: ["If we change this policy, we will update the date at the top. For significant changes, we will tell account holders by email."],
  },
];

export default function Privacy() {
  return (
    <div className="max-w-2xl mx-auto px-6 py-16 md:py-20">
      <h1 className="font-serif text-3xl md:text-4xl font-semibold text-neutral-900">Privacy policy</h1>
      <p className="mt-3 text-sm text-neutral-500">Last updated {UPDATED}</p>
      {SECTIONS.map((s) => (
        <section key={s.title} className="mt-10">
          <h2 className="text-lg font-semibold text-neutral-900">{s.title}</h2>
          {s.body?.map((p) => <p key={p} className="mt-3 text-neutral-700 leading-relaxed">{p}</p>)}
          {s.list && (
            <ul className="mt-3 space-y-2 list-disc pl-5 text-neutral-700 leading-relaxed">
              {s.list.map((li) => <li key={li} className="pl-1">{li}</li>)}
            </ul>
          )}
          {s.after && <p className="mt-3 text-neutral-700 leading-relaxed">{s.after}</p>}
        </section>
      ))}
      <p className="mt-12 text-sm text-neutral-500">
        Contact: <a href={`mailto:${EMAIL}`} className="text-neutral-900 underline underline-offset-2">{EMAIL}</a>
      </p>
    </div>
  );
}
