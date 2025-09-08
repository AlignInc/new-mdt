export function downloadFile(filename: string, content: BlobPart, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportMarkdown(markdown: string, filename = `record-${Date.now()}.md`) {
  downloadFile(filename, markdown, 'text/markdown;charset=utf-8');
}

export function exportJSON(data: unknown, filename = `record-${Date.now()}.json`) {
  const text = JSON.stringify(data, null, 2);
  downloadFile(filename, text, 'application/json;charset=utf-8');
}

// Export as a simple Word-compatible HTML document (.doc). Word can open HTML packaged as .doc
export function exportWordFromHtml(html: string, filename = `record-${Date.now()}.doc`) {
  const docHTML = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Document</title></head><body>${html}</body></html>`;
  // application/msword gives best association. Some browsers prefer application/octet-stream
  downloadFile(filename, docHTML, 'application/msword');
}

// Print to PDF via browser print dialog. This can’t auto-name the PDF, but works universally.
export function printHtml(html: string, title = '术前讨论记录') {
  const win = window.open('', '_blank');
  if (!win) return;
  const today = new Date().toLocaleDateString('zh-CN');
  win.document.open();
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>
  <style>
    @page { margin: 18mm 14mm; }
    @media print {
      body { margin: 26mm 14mm 18mm; }
      header.print-header, footer.print-footer { position: fixed; left: 0; right: 0; color: #666; font-size: 12px; }
      header.print-header { top: 0; border-bottom: 1px solid #ddd; padding: 6px 10mm; }
      footer.print-footer { bottom: 0; border-top: 1px solid #ddd; padding: 6px 10mm; }
      footer.print-footer .page-number:after { content: counter(page) ' / ' counter(pages); }
    }
    body { font-family: -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Inter,Helvetica,Arial,sans-serif; color: #111; }
    .prose { line-height: 1.6; }
    h1,h2,h3 { margin: 0.6em 0 0.4em; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #ddd; padding: 6px 8px; }
  </style>
  </head><body>
  <header class="print-header">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div>邯郸市第一医院 · 智能文书系统</div>
      <div>${title}（打印日期：${today}）</div>
    </div>
  </header>
  <footer class="print-footer">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div>HD First Hospital</div>
      <div class="page-number">第 </div>
    </div>
  </footer>
  <main>${html}</main>
  </body></html>`);
  win.document.close();
  setTimeout(() => { win.focus(); win.print(); }, 150);
}
