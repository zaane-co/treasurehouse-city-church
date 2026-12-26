import type { PushSupport } from "@/lib/push-client";

/**
 * The gentle "turn on notifications" banner on Home and the devotional (roadmap 1.2): what to
 * show, and how to unblock notifications in each browser. Kept apart from the browser so it can
 * be tested.
 */

export type PromptState =
  /** iPhone or iPad, not yet on the home screen: push only works once it is. */
  | "install-first"
  /** Push works here and isn't on yet: offer Turn on. */
  | "ask"
  /** The person blocked notifications: explain how to allow them again. */
  | "blocked"
  | "hidden";

export const SNOOZE_KEY = "notify-prompt-snoozed-until";
export const SNOOZE_DAYS = 7;

export function promptState(input: { support: PushSupport | "loading"; subscribed: boolean | null; snoozed: boolean }): PromptState {
  if (input.support === "loading" || input.support === "unsupported") return "hidden";
  if (input.snoozed) return "hidden";
  if (input.support === "needs-install") return "install-first";
  if (input.support === "blocked") return "blocked";
  // Still finding out whether this phone is already signed up: show nothing rather than flicker.
  if (input.subscribed === null || input.subscribed) return "hidden";
  return "ask";
}

export type Browser = "chrome-android" | "samsung" | "chrome" | "edge" | "firefox" | "safari-mac" | "safari-ios" | "other";

export function browserFrom(userAgent: string, maxTouchPoints = 0): Browser {
  const ua = userAgent;
  const iosDevice = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && maxTouchPoints > 1);
  if (iosDevice) return "safari-ios";
  if (/samsungbrowser/i.test(ua)) return "samsung";
  if (/edg\//i.test(ua)) return "edge";
  if (/firefox|fxios/i.test(ua)) return "firefox";
  if (/chrome|crios/i.test(ua)) return /android/i.test(ua) ? "chrome-android" : "chrome";
  if (/safari/i.test(ua) && /macintosh/i.test(ua)) return "safari-mac";
  return "other";
}

/** Plain steps to allow notifications again after saying no. */
export function unblockSteps(browser: Browser): string[] {
  switch (browser) {
    case "chrome-android":
      return [
        "Tap the three dots at the top right, then the ⓘ or Settings.",
        "Tap Site settings, then Notifications.",
        "Find this site and choose Allow, then come back and reload.",
      ];
    case "samsung":
      return [
        "Tap the menu (three lines) at the bottom, then Settings.",
        "Tap Sites and downloads, then Notifications.",
        "Allow this site, then come back and reload.",
      ];
    case "chrome":
    case "edge":
      return [
        "Click the icon just left of the web address (a padlock or sliders).",
        "Set Notifications to Allow.",
        "Reload this page.",
      ];
    case "firefox":
      return [
        "Click the padlock just left of the web address.",
        "Next to Send notifications, clear the Blocked setting.",
        "Reload this page and choose Allow when asked.",
      ];
    case "safari-mac":
      return [
        "In the menu bar choose Safari, then Settings, then Websites.",
        "Choose Notifications on the left.",
        "Set this site to Allow, then reload.",
      ];
    case "safari-ios":
      return [
        "Open the iPhone's Settings app, then Notifications.",
        "Find Treasurehouse in the list.",
        "Turn on Allow Notifications.",
      ];
    default:
      return [
        "Open your browser's settings for this site.",
        "Set Notifications to Allow.",
        "Come back and reload the page.",
      ];
  }
}
