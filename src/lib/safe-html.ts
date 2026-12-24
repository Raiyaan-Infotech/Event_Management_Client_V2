/**
 * Cleans HTML before the portal shows it.
 *
 * Messages, email previews and guest notes are rich text, and a guest's own name
 * is merged into some of them — so a name holding a script would run in the
 * host's session. Only what our editor and our emails use is let through:
 * everything not on the lists below is dropped, so a new trick is refused by
 * default instead of having to be known here.
 *
 * Browser only (DOMParser). The pages that use it draw after sign-in, in the
 * browser; on the server it returns "" rather than unclean HTML.
 */

const TAGS = new Set([
    "a", "b", "blockquote", "br", "center", "code", "div", "em", "font", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img",
    "li", "ol", "p", "pre", "s", "small", "span", "strike", "strong", "sub", "sup", "table", "tbody", "td", "tfoot", "th",
    "thead", "tr", "u", "ul",
]);
/** Removed with everything inside. Any other unknown tag loses its tag and keeps its (cleaned) text. */
const DROP = new Set([
    "script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "template", "noscript", "svg", "math", "link",
    "meta", "base", "title", "head", "form", "input", "button", "select", "textarea", "video", "audio", "source", "canvas", "portal",
]);
const ATTRS = new Set(["align", "alt", "bgcolor", "border", "cellpadding", "cellspacing", "color", "colspan", "dir", "height", "rowspan", "title", "valign", "width"]);
const STYLES = new Set([
    "background-color", "border", "border-bottom", "border-collapse", "border-color", "border-left", "border-radius", "border-right",
    "border-style", "border-top", "border-width", "color", "font-family", "font-size", "font-style", "font-weight", "height",
    "letter-spacing", "line-height", "margin", "margin-bottom", "margin-left", "margin-right", "margin-top", "max-width", "min-width",
    "padding", "padding-bottom", "padding-left", "padding-right", "padding-top", "text-align", "text-decoration", "text-transform",
    "vertical-align", "white-space", "width",
]);

/** The address when it is a harmless one, else null. */
function safeUrl(value: string, kind: "link" | "image"): string | null {
    // Browsers ignore control characters and spaces inside "java\nscript:".
    const url = value.replace(/[\u0000-\u0020\u007f-\u009f]+/g, "");
    if (/^https?:\/\//i.test(url)) return url;
    if (kind === "link") return /^(mailto|tel):/i.test(url) ? url : null;
    return /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(url) ? url : null;
}

function safeStyle(el: HTMLElement): string {
    const out: string[] = [];
    for (const name of Array.from(el.style)) {
        const value = el.style.getPropertyValue(name);
        const known = STYLES.has(name) || /^(border|padding|margin|background-color|text-decoration)(-|$)/.test(name);
        if (known && !/url\(|expression|image-set|var\(|\\/i.test(value)) out.push(`${name}:${value}`);
    }
    return out.join(";");
}

function cleanInto(from: Node, to: Node, doc: Document) {
    for (const node of Array.from(from.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE) { to.appendChild(doc.createTextNode(node.nodeValue ?? "")); continue; }
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        const el = node as HTMLElement;
        const tag = el.localName.toLowerCase();
        if (DROP.has(tag) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
        if (!TAGS.has(tag)) { cleanInto(el, to, doc); continue; }

        const copy = doc.createElement(tag);
        for (const { name, value } of Array.from(el.attributes)) if (ATTRS.has(name)) copy.setAttribute(name, value);
        // The editor's own classes (ql-align-center, ql-indent-1). Others could borrow the portal's styles.
        const classes = Array.from(el.classList).filter((c) => /^ql-[a-z0-9-]+$/.test(c));
        if (classes.length) copy.setAttribute("class", classes.join(" "));
        const style = safeStyle(el);
        if (style) copy.setAttribute("style", style);
        if (tag === "a") {
            const href = safeUrl(el.getAttribute("href") ?? "", "link");
            if (href) { copy.setAttribute("href", href); copy.setAttribute("target", "_blank"); copy.setAttribute("rel", "noopener noreferrer"); }
        }
        if (tag === "img") {
            const src = safeUrl(el.getAttribute("src") ?? "", "image");
            if (!src) continue;
            copy.setAttribute("src", src);
        }
        cleanInto(el, copy, doc);
        to.appendChild(copy);
    }
}

export function cleanHtml(html: string | null | undefined): string {
    if (!html || typeof window === "undefined") return "";
    // A parsed document is inert: nothing in it loads or runs.
    const source = new DOMParser().parseFromString(html, "text/html");
    const target = document.implementation.createHTMLDocument("");
    const box = target.createElement("div");
    cleanInto(source.body, box, target);
    return box.innerHTML;
}
