export type GmailUnreadMessage = {
  id: string;
  subject: string;
  from: string;
};

export type GmailSummary = {
  unreadCount: number;
  messages: GmailUnreadMessage[];
};

export async function getGmailSummary(accessToken: string): Promise<GmailSummary> {
  const headers = { Authorization: `Bearer ${accessToken}` };

  const labelRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX", { headers });
  if (!labelRes.ok) throw new Error("falha ao ler a caixa de entrada");
  const label = await labelRes.json();
  const unreadCount: number = label.messagesUnread ?? 0;

  let messages: GmailUnreadMessage[] = [];
  if (unreadCount > 0) {
    const listRes = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages?q=is:unread&maxResults=5",
      { headers },
    );
    if (listRes.ok) {
      const list = await listRes.json();
      const ids: string[] = (list.messages ?? []).map((m: { id: string }) => m.id);
      messages = await Promise.all(
        ids.map(async (id) => {
          const msgRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`,
            { headers },
          );
          const msg = await msgRes.json();
          const headerList: { name: string; value: string }[] = msg.payload?.headers ?? [];
          const get = (name: string) => headerList.find((h) => h.name === name)?.value ?? "";
          return { id, subject: get("Subject") || "(sem assunto)", from: get("From") };
        }),
      );
    }
  }

  return { unreadCount, messages };
}
