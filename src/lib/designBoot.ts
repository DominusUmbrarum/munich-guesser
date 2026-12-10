// Bewusst ohne "use client": wird im Server-Layout als Zeichenkette gebraucht.
export const K_DESIGN = "eship-design";
export const K_THEME = "eship-theme";

/** Inline-Skript für <head>: setzt Design und Modus vor dem ersten Bild, damit nichts aufblitzt. */
export const DESIGN_BOOT = `try{var h=document.documentElement,d=localStorage.getItem("${K_DESIGN}")==="classic"?"classic":"aura",t=localStorage.getItem("${K_THEME}")||"dark";if(t==="auto")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";if(t!=="light")t="dark";h.dataset.design=d;h.dataset.theme=d==="classic"?"dark":t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",d==="classic"?"#071A3D":t==="light"?"#E7E8ED":"#0B0B0D")}catch(e){}`;
