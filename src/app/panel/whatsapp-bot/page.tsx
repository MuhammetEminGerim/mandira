"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Check, Copy, MessageSquare, Send, Terminal } from "lucide-react";
import { usePanel } from "@/components/panel-context";
import { formatDateTimeTR } from "@/lib/format";

interface ChatBubble {
  id: string;
  sender: "customer" | "bot";
  text: string;
}

const SAMPLE_PROMPTS = [
  { label: "Belge kodu ile", text: "KRB-2026-101" },
  { label: "Sadece kesim belgesi", text: "KRB-2026-103" },
  { label: "Hisseli kayıt", text: "KRB-2026-104" },
];

export default function WhatsAppBotPage() {
  const { snapshot, refresh } = usePanel();
  const [phone, setPhone] = useState("05324112233");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const msgCounterRef = useRef(1);
  const [chat, setChat] = useState<ChatBubble[]>([
    {
      id: "welcome",
      sender: "bot",
      text: "WhatsApp Bot Simülatörü hazır. Müşteri gibi belge numarası (örn. KRB-2026-101) yazıp otomatik yanıtı anında test edebilirsiniz.",
    },
  ]);

  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "https://siteniz.vercel.app"
  );
  const webhookUrl = `${origin}/api/whatsapp/webhook`;

  async function sendTestMessage(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean) return;
    setSending(true);
    msgCounterRef.current += 1;
    const userBubble: ChatBubble = {
      id: `u-${msgCounterRef.current}`,
      sender: "customer",
      text: clean,
    };
    setChat((prev) => [...prev, userBubble]);
    setMessage("");

    try {
      const res = await fetch("/api/whatsapp/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, text: clean }),
      });
      const data = (await res.json()) as {
        replyText?: string;
        error?: string;
      };
      msgCounterRef.current += 1;
      const botBubble: ChatBubble = {
        id: `b-${msgCounterRef.current}`,
        sender: "bot",
        text: data.replyText || data.error || "Yanıt üretilemedi.",
      };
      setChat((prev) => [...prev, botBubble]);
      await refresh();
    } finally {
      setSending(false);
    }
  }

  async function copyWebhook() {
    await navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#111915]">
            Otomatik WhatsApp Botu ve Simülatör
          </h1>
          <p className="mt-1 text-sm text-[#4E5D55]">
            Müşteri WhatsApp&apos;tan Belge Numarası (KRB-2026-...) veya mesaj
            attığında Meta WhatsApp Cloud API üzerinden otomatik durum yanıtı
            gönderilir
          </p>
        </div>

        <div className="rounded-xl border border-[#DCE3DF] bg-white px-4 py-2 text-sm">
          Durum:{" "}
          <strong
            className={
              snapshot?.meta.whatsapp_api_connected
                ? "text-[#15803D]"
                : "text-[#111915]"
            }
          >
            {snapshot?.meta.whatsapp_api_connected
              ? "Meta Cloud API Bağlı (Canlı)"
              : "Simülasyon Modu (Webhook Hazır)"}
          </strong>
        </div>
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-12">
        <section className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#DCE3DF] bg-white lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3DF] bg-[#14532D] px-4 py-3.5 text-white sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <MessageSquare className="h-5 w-5 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-bold">
                  Canlı Bot Test Penceresi
                </div>
                <div className="text-xs text-[#BBF7D0]">
                  Gerçek /api/whatsapp/webhook bot motoruyla aynı yanıtı üretir
                </div>
              </div>
            </div>

            <label className="flex min-w-0 items-center gap-2 text-xs">
              <span className="shrink-0 text-[#BBF7D0]">Gönderen Tel:</span>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-32 min-w-0 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white placeholder:text-white/60 focus:outline-none tabular-nums"
              />
            </label>
          </div>

          <div className="flex-1 space-y-3 bg-[#EDF2EF] p-4 min-h-[340px] max-h-[460px] overflow-y-auto sm:p-5">
            {chat.map((item) => (
              <div
                key={item.id}
                className={`flex ${
                  item.sender === "customer" ? "justify-end" : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line break-words rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    item.sender === "customer"
                      ? "rounded-br-sm bg-[#14532D] text-white"
                      : "rounded-bl-sm border border-[#DCE3DF] bg-white text-[#111915]"
                  }`}
                >
                  {item.text}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-[#DCE3DF] bg-white p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample.text}
                  type="button"
                  onClick={() => sendTestMessage(sample.text)}
                  className="rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] px-2.5 py-1 text-xs font-semibold text-[#14532D] transition-colors duration-150 hover:bg-[#EDF2EF]"
                >
                  {sample.label}: {sample.text}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendTestMessage(message);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Belge No (örn. KRB-2026-101) yazın..."
                className="min-w-0 flex-1 rounded-xl border border-[#C6D2CB] px-3.5 py-2.5 text-sm focus:border-[#14532D] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#14532D] px-3 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#0F3F22] disabled:opacity-60 sm:px-4"
              >
                <Send className="h-4 w-4" />
                Gönder
              </button>
            </form>
          </div>
        </section>

        <section className="min-w-0 space-y-5 lg:col-span-5">
          <div className="min-w-0 rounded-2xl border border-[#DCE3DF] bg-white p-4 sm:p-5">
            <div className="flex items-center gap-2 font-bold text-[#111915]">
              <Terminal className="h-4 w-4 shrink-0 text-[#14532D]" />
              Meta WhatsApp Cloud API Kurulumu
            </div>
            <p className="mt-2 text-sm text-[#4E5D55]">
              Vercel&apos;e yayınladıktan sonra Meta for Developers &gt; WhatsApp
              &gt; Configuration ekranında aşağıdaki adresi girin:
            </p>

            <div className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] p-2.5">
              <code className="min-w-0 flex-1 truncate text-xs font-semibold text-[#111915]">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={copyWebhook}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#14532D] border border-[#DCE3DF]"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Kopyala
                  </>
                )}
              </button>
            </div>

            <ol className="mt-4 list-decimal space-y-1.5 break-words pl-5 text-xs text-[#4E5D55]">
              <li>
                Verify Token olarak <code className="break-all">WHATSAPP_VERIFY_TOKEN</code> (varsayılan:{" "}
                <code className="break-all">mandira_kurban_2026_verify</code>) girin.
              </li>
              <li>
                Webhook Fields bölümünden <code>messages</code> olayına abone
                olun.
              </li>
              <li>
                Vercel ortam değişkenlerine <code className="break-all">WHATSAPP_ACCESS_TOKEN</code> ve{" "}
                <code className="break-all">WHATSAPP_PHONE_NUMBER_ID</code> değerlerini ekleyin.
              </li>
            </ol>
          </div>

          <div className="rounded-2xl border border-[#DCE3DF] bg-white p-5">
            <h2 className="text-base font-bold text-[#111915]">
              Son bot sorgu kayıtları
            </h2>
            <div className="mt-3 max-h-64 space-y-3 overflow-y-auto">
              {(snapshot?.whatsapp_logs ?? []).length === 0 ? (
                <p className="text-xs text-[#4E5D55]">Henüz sorgu yok.</p>
              ) : (
                (snapshot?.whatsapp_logs ?? []).slice(0, 8).map((log) => (
                  <div
                    key={log.id}
                    className="border-b border-[#EDF2EF] pb-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between text-[#4E5D55] tabular-nums">
                      <span className="font-semibold text-[#111915]">
                        {log.sender_phone}
                      </span>
                      <span>{formatDateTimeTR(log.created_at)}</span>
                    </div>
                    <div className="mt-1 text-[#111915]">
                      Gelen: <strong>{log.incoming_text}</strong>
                      {log.matched_sale_code
                        ? ` · Eşleşen: ${log.matched_sale_code}`
                        : " · Eşleşme yok"}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
