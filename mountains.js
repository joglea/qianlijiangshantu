import "./mountains.css";
const grid = document.getElementById("grid"),
  nav = document.querySelector("nav"),
  q = document.getElementById("query"),
  total = document.getElementById("total");
const state = new URLSearchParams(location.search);
let chapter = Number(state.get("chapter")) || 0,
  rows = [];
q.value = state.get("q") || "";
function select() {
  let query = q.value.toLowerCase().trim().replaceAll("-", "");
  let n = 0;
  for (const { el, item, needle } of rows) {
    el.hidden =
      (chapter !== 0 && chapter !== item.chapter) || !needle.includes(query);
    if (!el.hidden) n++;
  }
  nav
    .querySelectorAll("button")
    .forEach((b, i) => b.setAttribute("aria-pressed", i === chapter));
  total.textContent =
    (n === rows.length ? "" : n + " / ") + rows.length + " 处";
  document.getElementById("empty").hidden = n > 0;
  if (chapter) state.set("chapter", chapter);
  else state.delete("chapter");
  if (query) state.set("q", q.value);
  else state.delete("q");
  history.replaceState(
    null,
    "",
    location.pathname + (state.size ? "?" + state : "") + location.hash,
  );
}
async function main() {
  const res = await fetch("./register/items.json");
  const data = await res.json();
  ["全卷", ...data.chapters].forEach((title, i) => {
    const b = document.createElement("button");
    b.textContent = title;
    b.onclick = () => {
      chapter = i;
      q.value = "";
      select();
      window.scrollTo(0, 0);
    };
    nav.append(b);
  });
  for (const item of data.items.filter((r) => r.type === "M")) {
    const el = document.createElement("article");
    const { id, name, scope } = item;
    const title = data.chapters[item.chapter - 1];
    el.id = id;
    const folio = "./folio.html?mountains&solo&angle=";
    el.innerHTML =
      '<div class="label"><span>' +
      id +
      '</span><h2><a href="' +
      folio +
      "front#" +
      id +
      '">' +
      name +
      "</a></h2><small>" +
      title +
      "　·　第 " +
      item.panel +
      " 段</small></div>" +
      '<div class="images">' +
      [
        ["source", "原卷"],
        ["front", "正面"],
        ["back", "背坡"],
      ]
        .map(
          ([face, label]) =>
            '<a aria-label="' +
            name +
            " " +
            label +
            '" href="' +
            (face === "source" ? "./folio.html?mountains" : folio + face) +
            "#" +
            id +
            '"><img loading="lazy" alt="' +
            name +
            " " +
            label +
            '" width="400" height="297" src="./register/peaks/' +
            id +
            "-" +
            face +
            '.webp"><b>' +
            label +
            "</b></a>",
        )
        .join("") +
      "</div>" +
      '<div class="links"><small>' +
      (scope === "群组" ? "群峰合建" : "独立山体") +
      "　" +
      item.model.count.toLocaleString("zh-CN") +
      ' 个高斯</small><a href="./forms.html#' +
      id +
      '">山势对照</a><a href="./?item=' +
      id +
      '&angle=back">入景环看</a><a href="./?item=' +
      id +
      '&angle=close&view=fly">贴山飞行 ↗</a></div>';
    rows.push({
      item,
      el,
      needle: (id + name + scope + title).toLowerCase().replaceAll("-", ""),
    });
    grid.append(el);
  }
  grid.insertAdjacentHTML(
    "beforeend",
    '<p id="empty" hidden>没有匹配的山峰。选择「全卷」可清空筛选。</p>',
  );
  q.oninput = () => {
    select();
    window.scrollTo(0, 0);
  };
  select();
  if (location.hash.length > 1)
    document
      .getElementById(location.hash.slice(1))
      ?.scrollIntoView({ block: "center" });
}
main().catch((err) => {
  grid.textContent = "无法载入图录，请通过网页服务器访问。";
  console.error(err);
});
