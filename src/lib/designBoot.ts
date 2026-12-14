// Bewusst ohne "use client": wird im Server-Layout als Zeichenkette gebraucht.
/** Früher wählbares Design („Klassisch“); wird beim Start gelöscht, es gibt nur noch Aura. */
export const K_DESIGN = "eship-design";
export const K_THEME = "eship-theme";

/** Inline-Skript für <head>: setzt den Modus vor dem ersten Bild, damit nichts aufblitzt. */
export const DESIGN_BOOT = `try{var h=document.documentElement,t=localStorage.getItem("${K_THEME}")||"dark";localStorage.removeItem("${K_DESIGN}");if(t==="auto")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";if(t!=="light")t="dark";h.dataset.design="aura";h.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",t==="light"?"#E7E8ED":"#0B0B0D")}catch(e){}`;
