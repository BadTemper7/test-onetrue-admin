import { useState } from "react";
import { getApiError, getPrivateDocumentKey, requestDocumentUrl } from "./api";

// Open the tab synchronously on click so browser popup blockers do not block
// the async authorization request. Never put a JWT in an href or query string.
export default function SecureFileLink({ href, children, className, ...props }) {
  const [busy, setBusy] = useState(false);
  const key = getPrivateDocumentKey(href);
  if (key === null) {
    if (!/^https?:\/\//i.test(String(href || ""))) return <span className={className}>{children}</span>;
    return <a {...props} href={href} className={className} target="_blank" rel="noopener noreferrer">{children}</a>;
  }
  const openDocument = async () => {
    if (busy) return;
    const tab = window.open("about:blank", "_blank");
    if (!tab) { window.alert("Please allow pop-ups to view the document."); return; }
    tab.opener = null;
    setBusy(true);
    try {
      const signedUrl = await requestDocumentUrl(key);
      if (!tab.closed) tab.location.replace(signedUrl);
    } catch (error) {
      if (!tab.closed) tab.close();
      window.alert(getApiError(error));
    } finally { setBusy(false); }
  };
  const { target, rel, ...buttonProps } = props;
  return <button {...buttonProps} type="button" className={className} disabled={busy} aria-busy={busy} onClick={openDocument}>{children}{busy ? " (Opening...)" : ""}</button>;
}
