const paths = {
  play: "M7 4l13 8-13 8z",
  pause: "M8 5v14M16 5v14",
  rev: "M11 6L3 12l8 6z M21 6l-8 6 8 6z",
  orbit: "M5 15a10 5 0 1 1 2 1.4M5 11v4h4 M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0",
  fly: "M3 11 21 3l-7 18-3-8zM11 13 21 3",
  reset: "M4 4v6h6 M4 10a8 8 0 1 1 2.1 8",
  peak: "M2 19 11 4l5 9 3-5 4 11H2zM8 10l3 2 2-2",
  water:
    "M2 7q2-2 5 0t5 0 5 0 5 0M2 12q2-2 5 0t5 0 5 0 5 0M2 17q2-2 5 0t5 0 5 0 5 0",
  eye: "M2 12Q12-2 22 12 12 26 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  help: "M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.25",
  full: "M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6",
  book: "M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 0-5-2-10 0z M12 6v14",
  cross: "M5 5l14 14M19 5 5 19",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
};
export function icon(button, id) {
  button.querySelector("svg")?.remove();
  button.insertAdjacentHTML(
    "afterbegin",
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      paths[id] +
      '"/></svg>',
  );
}
for (const button of document.querySelectorAll("[data-icon]"))
  icon(button, button.dataset.icon);
