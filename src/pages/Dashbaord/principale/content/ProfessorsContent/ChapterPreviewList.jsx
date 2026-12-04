import React, { useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBookOpen,
  faChevronDown,
  faCircleExclamation,
  faFileLines,
  faFilePdf,
  faImage,
  faMusic,
  faVideo,
} from "@fortawesome/free-solid-svg-icons";
import RichContent from "../../../../../components/richtext/RichContent";

/**
 * Aperçu des chapitres d'un cours (détails du cours côté professeur) : liste ordonnée — numéro, titre,
 * court extrait en texte brut du contenu et indicateurs de médias (images, vidéos, audio, PDF, documents) ;
 * chaque chapitre se déplie pour afficher son contenu complet avec le même rendu que le lecteur de cours
 * (RichContent : HTML assaini, médias résolus, visionneuse).
 */
const PREVIEW_LENGTH = 160;
const DOC_LINK_RE = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|txt|csv|zip|rar)(?:$|[?#])/i;
const isPdfFile = (name, type) =>
  /\.pdf(?:$|[?#])/i.test(String(name || "").trim()) || /pdf/i.test(String(type || ""));

const parseChapterHtml = (html) => {
  if (!html || typeof DOMParser === "undefined") return null;
  try {
    // Parsed in a detached document (never inserted in the page): only used to read text and count media.
    return new DOMParser().parseFromString(`<div>${html}</div>`, "text/html").body;
  } catch {
    return null;
  }
};

/** Texte brut du contenu (sans balises ni pastilles de pièces jointes), tronqué à ~160 caractères. */
export const chapterPlainPreview = (html, max = PREVIEW_LENGTH) => {
  const root = parseChapterHtml(html);
  if (!root) return "";
  root
    .querySelectorAll(".rc-attachment, video, audio, script, style, figcaption")
    .forEach((n) => n.remove());
  // Keep words apart once the block tags are gone
  root
    .querySelectorAll("br, p, div, li, h1, h2, h3, h4, h5, h6, td, th")
    .forEach((n) => n.insertAdjacentText("afterend", " "));
  const text = (root.textContent || "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
};

/** Nombre de médias du contenu : { images, videos, audios, pdfs, documents }. */
export const chapterMediaCounts = (html) => {
  const counts = { images: 0, videos: 0, audios: 0, pdfs: 0, documents: 0 };
  const root = parseChapterHtml(html);
  if (!root) return counts;
  counts.images = Array.from(root.querySelectorAll("img")).filter((img) => !img.closest(".rc-attachment")).length;
  counts.videos = root.querySelectorAll("video").length;
  counts.audios = root.querySelectorAll("audio").length;
  const addFile = (name, type) => {
    if (isPdfFile(name, type)) counts.pdfs += 1;
    else counts.documents += 1;
  };
  // Pièces jointes de l'éditeur (pastille .rc-attachment portant data-file-name / data-file-type)
  const chips = Array.from(root.querySelectorAll(".rc-attachment"));
  chips.forEach((chip) => {
    const meta = chip.querySelector("[data-file-name]") || chip;
    const nameNode = chip.querySelector(".rc-attachment-name") || meta;
    addFile(meta.getAttribute("data-file-name") || nameNode.textContent, meta.getAttribute("data-file-type"));
  });
  // Liens de fichiers hors pastille (anciens chapitres) : attribut data-file-* ou extension de document
  root.querySelectorAll("a[href]").forEach((a) => {
    if (a.closest(".rc-attachment")) return;
    const href = a.getAttribute("href") || "";
    const name = a.getAttribute("data-file-name") || "";
    if (name || a.hasAttribute("data-file-id") || DOC_LINK_RE.test(href)) {
      addFile(name || href, a.getAttribute("data-file-type"));
    }
  });
  return counts;
};

const MEDIA_BADGES = [
  {
    key: "images",
    icon: faImage,
    label: (n) => `${n} image${n > 1 ? "s" : ""}`,
    className: "bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800",
  },
  {
    key: "videos",
    icon: faVideo,
    label: (n) => `${n} vidéo${n > 1 ? "s" : ""}`,
    className:
      "bg-purple-50 text-purple-700 border-purple-100 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800",
  },
  {
    key: "audios",
    icon: faMusic,
    label: (n) => `${n} audio${n > 1 ? "s" : ""}`,
    className:
      "bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
  },
  {
    key: "pdfs",
    icon: faFilePdf,
    label: (n) => `${n} PDF`,
    className: "bg-red-50 text-red-700 border-red-100 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800",
  },
  {
    key: "documents",
    icon: faFileLines,
    label: (n) => `${n} document${n > 1 ? "s" : ""}`,
    className:
      "bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
  },
];

const chapterKey = (chapter, index) => String(chapter?.id ?? `idx-${index}`);

const ChapterPreviewList = ({ chapters, loading = false, error = false, onSeeAll, renderContent }) => {
  const [expanded, setExpanded] = useState(() => new Set());
  const list = useMemo(() => (Array.isArray(chapters) ? chapters : []), [chapters]);
  const items = useMemo(
    () =>
      list.map((chapter, index) => {
        const html = chapter.processedContent || chapter.contenu || "";
        return {
          key: chapterKey(chapter, index),
          number: index + 1,
          chapter,
          html,
          preview: chapterPlainPreview(html),
          media: chapterMediaCounts(html),
        };
      }),
    [list],
  );

  const toggle = (key) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div
        className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2"
        style={{
          background: "#f8faff",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <FontAwesomeIcon
            icon={faBookOpen}
            className="text-indigo-600"
            style={{
              fontSize: 14,
            }}
          />
          <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
            Chapitres{!loading && items.length > 0 ? ` (${items.length})` : ""}
          </span>
        </div>
        {onSeeAll && items.length > 0 && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 dark:text-indigo-300 transition-colors flex-shrink-0"
          >
            Tout afficher
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-4 sm:p-6 space-y-3" aria-busy="true" aria-label="Chargement des chapitres">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-start gap-3 animate-pulse">
              <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-gray-700 flex-shrink-0" />
              <div className="flex-1 space-y-2 pt-1">
                <div className="h-3 bg-slate-200 dark:bg-gray-700 rounded w-1/3" />
                <div className="h-3 bg-slate-200 dark:bg-gray-700 rounded w-5/6" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-4 sm:p-6 flex items-start gap-2 text-sm text-red-700 dark:text-red-300" role="alert">
          <FontAwesomeIcon icon={faCircleExclamation} className="mt-0.5 flex-shrink-0" />
          <span>Impossible de charger les chapitres de ce cours.</span>
        </div>
      ) : items.length === 0 ? (
        <div className="p-6 sm:p-8 text-center">
          <div className="mx-auto w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mb-3">
            <FontAwesomeIcon icon={faBookOpen} className="text-slate-400" />
          </div>
          <p className="text-sm text-slate-500 m-0">Aucun chapitre pour ce cours</p>
        </div>
      ) : (
        <ol className="divide-y divide-slate-100 m-0 p-0 list-none">
          {items.map(({ key, number, chapter, html, preview, media }) => {
            const isOpen = expanded.has(key);
            const badges = MEDIA_BADGES.filter((b) => media[b.key] > 0);
            const panelId = `chapter-preview-${key}`;
            return (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => toggle(key)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="w-full text-left px-4 sm:px-6 py-3 sm:py-4 flex items-start gap-3 hover:bg-slate-50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400"
                >
                  <span className="flex items-center justify-center w-8 h-8 bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300 rounded-full text-sm font-semibold flex-shrink-0">
                    {number}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm sm:text-base font-semibold text-slate-900 break-words">
                      {chapter.titre || `Chapitre ${number}`}
                    </span>
                    {chapter.description && (
                      <span className="block text-xs text-slate-500 mt-0.5 break-words">{chapter.description}</span>
                    )}
                    {!isOpen && (
                      <span className="block text-sm text-slate-600 mt-1 line-clamp-2 break-words">
                        {preview || (badges.length > 0 ? "Contenu multimédia" : "Aucun contenu pour ce chapitre.")}
                      </span>
                    )}
                    {badges.length > 0 && (
                      <span className="flex flex-wrap gap-1.5 mt-2">
                        {badges.map((b) => (
                          <span
                            key={b.key}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${b.className}`}
                          >
                            <FontAwesomeIcon icon={b.icon} style={{ fontSize: 10 }} />
                            {b.label(media[b.key])}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <FontAwesomeIcon
                    icon={faChevronDown}
                    className={`text-slate-400 mt-2 flex-shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                    style={{ fontSize: 12 }}
                  />
                </button>
                {isOpen && (
                  <div id={panelId} className="px-4 sm:px-6 pb-4 sm:pb-5 sm:pl-[4.25rem]">
                    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 sm:p-4 overflow-x-auto">
                      {html ? (
                        renderContent ? (
                          renderContent(html)
                        ) : (
                          <RichContent html={html} className="text-slate-700 dark:text-gray-200" />
                        )
                      ) : (
                        <p className="text-sm text-slate-500 italic m-0">Aucun contenu disponible pour ce chapitre.</p>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};

export default ChapterPreviewList;
