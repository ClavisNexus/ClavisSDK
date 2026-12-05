import { SetupApiError } from "./org-api.js";
import { incorporationInvalidRefusal } from "./org-creation.js";
import { LEGAL_ORIGIN, type HumanAction, type OrgCardView, type OrgPricingView } from "./types.js";

/** What to pass to checkout: Pro for an Org on Free and Pro, or the signature card for an Org on the earlier card plans. */
export type CardCheckoutOptions = {
  /**
   * For an Org on Free and Pro. Set this true only once the customer has read the purchase terms the first call returns in
   * `human.message` and agreed to them and to monthly automatic renewal. Whether to agree is the customer's decision, and the
   * SDK never sets it true by default.
   */
  agreeAutoRenewal?: boolean;
  /** For the signature card: `meter`, which is metered and the default, or `bundle`, the monthly bundle. */
  offer?: "meter" | "bundle";
  /**
   * For the signature card. Set this true only once the customer has consented to their billing data going to the payment
   * provider in the United States, for payment and billing. Whether to consent is the customer's decision, and the SDK never
   * sets it true by default.
   */
  consentBillingData?: boolean;
  /** The language the purchase terms or the consent statement are shown in, `en` or `ja`, defaulting to `en`. The purchase record is tied to the wording in that language. */
  lang?: "en" | "ja";
};

type Refusal = { ok: false; error: string; human?: HumanAction };

export function checkoutLang(raw: unknown): "en" | "ja" {
  return raw === "ja" ? "ja" : "en";
}

/** The same consent statement as the card screen on developers. */
const BILLING_CONSENT = {
  en: {
    lead: "Subscribing needs the customer's own consent. Show them the statement below and ask. Do not consent on their behalf.",
    statement:
      "I consent to Clavis providing Polar Software Inc. in the United States with my Clavis account identifier, the organisation ID, the feature being purchased, and, after purchase, the organisation's usage of that feature (counts and times), for payment and billing. Polar handles that data under its own privacy notice.",
    info: (privacyUrl: string) =>
      `Section 5 of the Privacy Notice (${privacyUrl}) sets out the destination country, an outline of the United States regime, and Polar's measures. Without consent you cannot subscribe, and nothing is sent to Polar.`,
    versions: (terms: string, dpa: string) => `This purchase is made under Customer Terms ${terms} and DPA ${dpa}.`,
    next: "If they consent, run again with --consent-billing-data (MCP: consent_billing_data: true).",
  },
  ja: {
    lead: "購入には顧客本人の同意が要ります。次の文を見せて確かめてください。代わりに同意しないでください。",
    statement:
      "決済と請求のため、Clavis アカウント識別子、Org ID と購入する機能、および購入後の利用量（件数と日時）を、米国の Polar Software Inc. に提供することに同意します。Polar は自らのプライバシー通知に従って取り扱います。",
    info: (privacyUrl: string) =>
      `移転先の国、米国の制度の概要、Polar の措置はプライバシー通知の第 5 節（${privacyUrl}）にあります。同意しない場合は購入できず、Polar へは何も送りません。`,
    versions: (terms: string, dpa: string) => `この購入は、組織の契約 ${terms} と DPA ${dpa} のもとで行います。`,
    next: "同意を得たら、--consent-billing-data（MCP: consent_billing_data: true）を付けてもう一度実行します。",
  },
} as const;

export function billingConsentHuman(acceptance: OrgCardView["acceptance"], lang: "en" | "ja"): HumanAction {
  const copy = BILLING_CONSENT[lang];
  return {
    needs_human: "terms",
    message: [
      copy.lead,
      copy.statement,
      copy.info(`${LEGAL_ORIGIN}/${lang}/privacy`),
      copy.versions(acceptance.customer_terms_version, acceptance.dpa_version),
      copy.next,
    ].join("\n"),
  };
}

/**
 * The Pro purchase terms, as the developers purchase screen shows them before payment, and the statements the purchase record
 * keeps in the language shown.
 */
const PRO_REVIEW = {
  en: {
    lead: "Subscribing to Pro needs the customer's own agreement. Show them everything below and ask. Do not agree on their behalf.",
    terms: [
      ["Seller", "DeepDive, Inc."],
      ["Price", "USD 25 per month, excluding tax. New usage stops at the included limits. There are no additional usage charges."],
      ["Tax", "Calculated from your billing address and shown on the payment page before you pay. We do not add Japanese consumption tax."],
      ["When you pay", "The first month is charged when you confirm the order on the payment page. After that, you are charged on the same date each month (or the last day of a shorter month) until you cancel."],
      ["Payment method", "Credit or debit card, entered on Stripe's payment page."],
      ["When it starts", "As soon as we confirm the payment, normally right after checkout."],
      ["Renewal and cancellation", "Renews automatically every month until you cancel. The person who buys the plan can cancel online under “Manage billing or cancel” in the developers portal. Cancellation takes effect at the end of the current month, and the plan stays available until then."],
      ["Withdrawal and refunds", "A confirmed order cannot be withdrawn, and cancelling does not refund the rest of the month."],
      ["Price changes", "We may change the price. We will tell you before a change takes effect."],
    ],
    refundLink: "When we refund (Customer Terms, section 3)",
    links: [["Customer Terms", "customer-terms"], ["Data Processing Agreement (DPA)", "dpa"], ["Commerce disclosure", "commerce-disclosure"]],
    agreements: [
      "For this organisation, I agree to the Customer Terms.",
      "I have read the Data Processing Agreement (DPA), which forms part of the Customer Terms.",
      "I accept these terms and agree to monthly automatic renewal.",
    ],
    separator: ": ",
    versions: (terms: string, dpa: string) => `This purchase is made under Customer Terms ${terms} and DPA ${dpa}.`,
    next: "If they agree, run again with --agree-auto-renewal (MCP: agree_auto_renewal: true).",
  },
  ja: {
    lead: "Pro の購入には顧客本人の同意が要ります。次の内容をすべて見せて確かめてください。代わりに同意しないでください。",
    terms: [
      ["販売事業者", "株式会社DeepDive"],
      ["料金", "月額 USD 25（税別）です。利用枠に達すると新しい利用は止まり、超過料金はかかりません。"],
      ["税", "請求先の住所から計算し、決済画面で支払いの前に表示します。日本の顧客には消費税を加算しません。"],
      ["支払時期", "初月分は、決済画面で申込みを確定した時に請求します。その後は解約するまで、毎月同じ日付（その日付が無い月は月末）に請求します。"],
      ["支払方法", "クレジットカードまたはデビットカードです。カードは Stripe の決済画面で入力します。"],
      ["利用の開始", "支払いを確かめた時から使えます。通常は決済の直後です。"],
      ["自動更新と解約", "解約するまで毎月自動で更新します。購入した方が、developers の「請求の管理・解約」からオンラインで解約できます。解約はその月の終わりに効き、それまでは使えます。"],
      ["取消しと返金", "申込みを確定したあとの取消しと、解約した月の残りの日割りの返金はしません。"],
      ["価格の変更", "価格を変えることがあります。変えるときは、効力の前にお知らせします。"],
    ],
    refundLink: "返金の条件（組織の契約 第 3 節）",
    links: [["組織の契約", "customer-terms"], ["データ処理契約（DPA）", "dpa"], ["特定商取引法に基づく表記", "commerce-disclosure"]],
    agreements: [
      "この組織について、組織の契約に同意します。",
      "データ処理契約（DPA）を、組織の契約の一部として読みました。",
      "上記の内容を確認し、毎月の自動更新に同意します。",
    ],
    separator: "：",
    versions: (terms: string, dpa: string) => `この購入は、組織の契約 ${terms} と DPA ${dpa} のもとで行います。`,
    next: "同意を得たら、--agree-auto-renewal（MCP: agree_auto_renewal: true）を付けてもう一度実行します。",
  },
} as const;

/** The Pro purchase terms and the statements to agree to, for the customer to read before Passkey. */
export function proReviewHuman(acceptance: OrgCardView["acceptance"], lang: "en" | "ja"): HumanAction {
  const copy = PRO_REVIEW[lang];
  const doc = (kind: string) => `${LEGAL_ORIGIN}/${lang}/${kind}`;
  const terms = copy.terms.map(([label, value], i) =>
    i === copy.terms.length - 2
      ? `${label}${copy.separator}${value} ${copy.refundLink}${copy.separator}${doc("customer-terms")}#section-3`
      : `${label}${copy.separator}${value}`,
  );
  return {
    needs_human: "terms",
    message: [
      copy.lead,
      ...terms,
      ...copy.links.map(([label, kind]) => `${label}${copy.separator}${doc(kind)}`),
      ...copy.agreements,
      copy.versions(acceptance.customer_terms_version, acceptance.dpa_version),
      copy.next,
    ].join("\n"),
  };
}

function dateOf(unix: number): string {
  return new Date(unix * 1000).toISOString();
}

/** Why an Org on Free and Pro cannot start a Pro checkout now, read from its plan. Null when it can. */
export function proCheckoutClosedRefusal(pricing: OrgPricingView): Refusal | null {
  if (pricing.checkout_open === true) return null;
  if (pricing.status === "active" || pricing.plan !== "free") {
    return { ok: false, error: "already_subscribed — this Org already has a subscription. Manage it on developers." };
  }
  if (pricing.status === "past_due") {
    return { ok: false, error: "payment_overdue — a payment for this Org's subscription is overdue. The buyer can check it on developers." };
  }
  if (pricing.status === "pending") {
    return { ok: false, error: "checkout_pending — a purchase for this Org is not finished or not yet confirmed. Check clavis status again later." };
  }
  const at = typeof pricing.checkout_opens_at === "number" ? pricing.checkout_opens_at : null;
  if (at && pricing.checkout_wait === "age") {
    return { ok: false, error: `checkout_closed — an Org can subscribe 7 days after it was created, from ${dateOf(at)}.` };
  }
  if (at && pricing.checkout_wait === "hold") {
    return { ok: false, error: `checkout_closed — after a payment dispute or fraud report, this Org can't subscribe until ${dateOf(at)}.` };
  }
  return { ok: false, error: "checkout_closed — Pro checkout is not open right now." };
}

export function incorporationNeededRefusal(orgId: string, stale: boolean): Refusal {
  const why = stale
    ? "The Customer Terms have a newer version, so the place of incorporation must be declared again."
    : "Set the place of incorporation before subscribing.";
  return {
    ok: false,
    error: stale ? "incorporation_stale" : "incorporation_required",
    human: {
      needs_human: "terms",
      message: `${why} Run: clavis incorporation-set ${orgId} --incorporation CODE --accept-customer-terms (MCP: clavis_incorporation_set), after the customer agrees.`,
    },
  };
}

export function purchaseRegionClosedRefusal(incorporation: string): Refusal {
  return {
    ok: false,
    error: `region_closed — new subscriptions are not accepted right now for Orgs incorporated in ${incorporation}.`,
  };
}

export function declarationRegionClosedRefusal(incorporation: string): Refusal {
  return {
    ok: false,
    error: `region_closed — ${incorporation} cannot be declared as the place of incorporation right now. GET /orgs/regions lists the closed places.`,
  };
}

/** Turn the API's reason for refusing a checkout into wording that says what happened. Anything else is null. */
export function checkoutRefusal(e: unknown, args: { orgId: string; incorporation: string }): Refusal | null {
  if (!(e instanceof SetupApiError)) return null;
  switch (e.code) {
    case "REGION_CLOSED":
      return purchaseRegionClosedRefusal(args.incorporation);
    case "INCORPORATION":
      return incorporationNeededRefusal(args.orgId, e.message === "incorporation_stale");
    case "AGE_INELIGIBLE":
      return { ok: false, error: "age_ineligible — an organisation contract can be made by someone who is 18 or older." };
    case "AGE_BAND_REQUIRED":
      return {
        ok: false,
        error: "age_band_required — this account has no age record, so the organisation contract can't continue.",
      };
    case "BILLING_SUBJECT":
      return {
        ok: false,
        error:
          "billing_subject_taken — this account already pays for another Org. Another owner or admin of this Org can subscribe instead.",
      };
    case "CHECKOUT_CLOSED":
      return { ok: false, error: "checkout_closed — the card checkout is not open right now." };
    case "ORG_TOO_NEW":
      return { ok: false, error: "org_too_new — an Org can subscribe 7 days after it was created." };
    case "UPGRADE_BLOCKED":
      return { ok: false, error: "upgrade_blocked — after a payment dispute or fraud report, this Org can't subscribe for now." };
    case "PAYMENT_FAILURES":
      return { ok: false, error: "payment_failures — card payments for this Org failed several times in the last 24 hours. Try again later." };
    case "SUBSCRIPTION_EXISTS":
      return { ok: false, error: "subscription_exists — this Org already has a subscription or an unfinished purchase. Check clavis status." };
    case "CHECKOUT_RATE_LIMITED":
      return { ok: false, error: "checkout_rate_limited — too many checkouts were started today for this account or Org. Try again tomorrow." };
    case "CHECKOUT_EXPIRED":
      return { ok: false, error: "checkout_expired — the checkout expired before it opened. Run card-checkout again." };
    case "BILLING_UNAVAILABLE":
      return { ok: false, error: "billing_unavailable — the payment provider could not be reached. Try again later." };
    default:
      return null;
  }
}

/** Turn the API's reason for refusing a place-of-incorporation declaration into wording that says what happened. Anything else is null. */
export function incorporationSetRefusal(e: unknown, incorporation: string): Refusal | null {
  if (!(e instanceof SetupApiError)) return null;
  if (e.code === "REGION_CLOSED") return declarationRegionClosedRefusal(incorporation);
  if (e.code === "INCORPORATION") return incorporationInvalidRefusal(incorporation);
  return null;
}
