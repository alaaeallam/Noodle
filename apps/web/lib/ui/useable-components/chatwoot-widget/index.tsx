"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { useDirection } from "@/lib/context/direction/DirectionContext";
import useUser from "@/lib/hooks/useUser";

declare global {
  interface Window {
    chatwootSettings?: {
      hideMessageBubble?: boolean;
      position?: "left" | "right";
      locale?: string;
      type?: "standard" | "expanded_bubble";
    };
    chatwootSDK?: {
      run: (opts: { websiteToken: string; baseUrl: string }) => void;
    };
    $chatwoot?: {
      setUser: (
        id: string,
        user: {
          email?: string;
          name?: string;
          phone_number?: string;
          avatar_url?: string;
          identifier_hash?: string;
        }
      ) => void;
      setCustomAttributes: (
        attrs: Record<string, string | number | boolean>
      ) => void;
      setLocale: (locale: string) => void;
      toggle: (state?: "open" | "close") => void;
      reset: () => void;
    };
  }
}

const DEFAULT_BASE_URL = "https://support.alaaeallam.com";
const DEFAULT_WEBSITE_TOKEN = "wuG13WcpAa87r5EWziNZ4Fzu";

export function normalizePhoneE164(raw?: string | null): string | undefined {
  const cleaned = String(raw || "")
    .trim()
    .replace(/[\s\-()]/g, "");
  if (!cleaned) return undefined;
  if (/^\+\d{8,15}$/.test(cleaned)) return cleaned;
  if (/^00\d{8,15}$/.test(cleaned)) return `+${cleaned.slice(2)}`;
  if (/^01[0125]\d{8}$/.test(cleaned)) return `+2${cleaned}`;
  if (/^05\d{8}$/.test(cleaned)) return `+966${cleaned.slice(1)}`;
  if (/^201[0125]\d{8}$/.test(cleaned)) return `+${cleaned}`;
  return undefined;
}

export default function ChatwootWidget() {
  const { isLoggedIn, profile } = useUser();
  const locale = useLocale();
  const dir = useDirection();
  const [isReady, setIsReady] = useState(false);

  const fingerprintRef = useRef<string | null>(null);
  const wasIdentifiedRef = useRef(false);

  const enabled = process.env.NEXT_PUBLIC_CHATWOOT_ENABLED !== "false";
  const baseUrl = (
    process.env.NEXT_PUBLIC_CHATWOOT_BASE_URL || DEFAULT_BASE_URL
  ).replace(/\/+$/, "");
  const websiteToken =
    process.env.NEXT_PUBLIC_CHATWOOT_WEBSITE_TOKEN || DEFAULT_WEBSITE_TOKEN;
  const chatwootLocale = locale.split("-")[0] === "ar" ? "ar" : "en";

  useEffect(() => {
    if (!enabled || !websiteToken || typeof window === "undefined") {
      return;
    }

    const handleReady = () => {
      setIsReady(true);
    };

    window.addEventListener("chatwoot:ready", handleReady);

    if (window.$chatwoot) {
      setIsReady(true);
    }

    if (!document.getElementById("chatwoot-sdk-script")) {
      window.chatwootSettings = {
        hideMessageBubble: false,
        position: dir === "rtl" ? "left" : "right",
        locale: chatwootLocale,
        type: "standard",
      };

      const script = document.createElement("script");
      script.id = "chatwoot-sdk-script";
      script.src = `${baseUrl}/packs/js/sdk.js`;
      script.defer = true;
      script.async = true;
      script.onload = () => {
        window.chatwootSDK?.run({
          websiteToken,
          baseUrl,
        });
      };
      document.body.appendChild(script);
    }

    return () => {
      window.removeEventListener("chatwoot:ready", handleReady);
    };
  }, [enabled, websiteToken, baseUrl, dir, chatwootLocale]);

  useEffect(() => {
    if (!isReady || typeof window === "undefined") return;
    window.$chatwoot?.setLocale(chatwootLocale);
  }, [isReady, chatwootLocale]);

  useEffect(() => {
    if (!isReady || typeof window === "undefined" || !window.$chatwoot) {
      return;
    }

    if (isLoggedIn && profile?._id) {
      const normalizedPhone = normalizePhoneE164(profile.phone);
      const nextFingerprint = `${profile._id}|${profile.name || ""}|${
        profile.email || ""
      }|${normalizedPhone || ""}`;

      if (fingerprintRef.current !== nextFingerprint) {
        window.$chatwoot.setUser(profile._id, {
          name: profile.name || undefined,
          email: profile.email || undefined,
          phone_number: normalizedPhone,
        });
        window.$chatwoot.setCustomAttributes({
          noodle_user_id: profile._id,
          noodle_phone: normalizedPhone || profile.phone || "",
          source: "web_storefront",
        });
        fingerprintRef.current = nextFingerprint;
        wasIdentifiedRef.current = true;
      }
    } else if (!isLoggedIn && wasIdentifiedRef.current) {
      window.$chatwoot.reset();
      fingerprintRef.current = null;
      wasIdentifiedRef.current = false;
    }
  }, [isReady, isLoggedIn, profile]);

  return null;
}
