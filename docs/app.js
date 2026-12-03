// Página de download do PhotoSearcher.
// Com o servidor (pagina/servidor.py): usa /api/versao e os links fixos /baixar/<sistema>.
// Sem servidor (por exemplo, publicada só como arquivos no GitHub Pages): consulta a API do GitHub direto.
const REPO = "paulagpoulos/PhotoSearcher-updates";
const RELEASES = `https://github.com/${REPO}/releases/latest`;

const SISTEMAS = {
  "mac-apple-silicon": { titulo: "Mac com chip Apple", det: "M1, M2, M3, M4 ou mais novo", botao: "Baixar para Mac (chip Apple)" },
  "mac-intel": { titulo: "Mac com Intel", det: "Macs com processador Intel", botao: "Baixar para Mac (Intel)" },
  "windows": { titulo: "Windows", det: "Windows 10 e 11 · instalador", botao: "Baixar para Windows" },
  "windows-portatil": { titulo: "Windows portátil", det: "Windows 10 e 11 · .zip, sem instalar", botao: "Baixar versão portátil" },
};

function sistemaDoArquivo(nome) {
  const n = nome.toLowerCase();
  if (n.endsWith(".dmg")) {
    if (n.includes("apple-silicon") || n.includes("arm64")) return "mac-apple-silicon";
    if (n.includes("intel") || n.includes("x86_64")) return "mac-intel";
  }
  if (n.endsWith(".exe") && n.includes("windows")) return "windows";
  if (n.endsWith(".zip") && n.includes("windows")) return "windows-portatil";
  return null;
}

async function versaoPeloServidor() {
  const r = await fetch("/api/versao", { headers: { Accept: "application/json" } });
  if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) throw new Error("sem servidor");
  const info = await r.json();
  for (const chave of Object.keys(info.arquivos)) info.arquivos[chave].link = `/baixar/${chave}`;
  return info;
}

async function versaoPeloGitHub() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } });
  if (r.status === 404) return { disponivel: false, arquivos: {}, pagina_releases: RELEASES };
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const rel = await r.json();
  const arquivos = {};
  for (const a of rel.assets || []) {
    const chave = sistemaDoArquivo(a.name);
    if (chave && !arquivos[chave]) arquivos[chave] = { nome: a.name, url: a.browser_download_url, link: a.browser_download_url, tamanho: a.size };
  }
  return {
    disponivel: Object.keys(arquivos).length > 0,
    versao: (rel.tag_name || "").replace(/^v/i, ""),
    data: rel.published_at,
    notas_url: rel.html_url,
    pagina_releases: RELEASES,
    arquivos,
  };
}

// Qual instalador combina com o computador de quem está visitando
async function detectarSistema() {
  const ua = navigator.userAgent || "";
  const plat = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  if (/iPhone|iPad|Android/i.test(ua)) return { chave: null, celular: true };
  if (/Win/i.test(plat) || /Windows/i.test(ua)) return { chave: "windows" };
  if (/Mac/i.test(plat) || /Mac OS X/i.test(ua)) {
    // Chrome/Edge informam a arquitetura; no Safari tenta pela placa de vídeo; na dúvida, chip Apple (mais comum hoje)
    try {
      if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
        const { architecture } = await navigator.userAgentData.getHighEntropyValues(["architecture"]);
        if (architecture === "x86") return { chave: "mac-intel" };
        if (architecture === "arm") return { chave: "mac-apple-silicon" };
      }
    } catch (_) { /* segue para a próxima tentativa */ }
    try {
      const gl = document.createElement("canvas").getContext("webgl");
      const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
      const placa = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "";
      if (/Intel|AMD|Radeon/i.test(placa)) return { chave: "mac-intel", palpite: true };
    } catch (_) { /* sem WebGL */ }
    return { chave: "mac-apple-silicon", palpite: true };
  }
  return { chave: null };
}

function tamanho(bytes) {
  if (!bytes) return "";
  return `${(bytes / 1048576).toFixed(0)} MB`;
}

function dataBR(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

function montarCartoes(info, recomendado) {
  const caixa = document.getElementById("cartoes");
  caixa.innerHTML = "";
  for (const [chave, s] of Object.entries(SISTEMAS)) {
    const arq = info.arquivos[chave];
    const el = document.createElement("article");
    el.className = "cartao" + (chave === recomendado ? " recomendado" : "");
    const tag = chave === recomendado ? '<span class="tag">Recomendado para este computador</span>' : "";
    const det = arq ? `${s.det} · ${tamanho(arq.tamanho)}` : `${s.det} · em breve`;
    el.innerHTML = `${tag}<h3>${s.titulo}</h3><p class="det">${det}</p>`;
    const a = document.createElement("a");
    a.className = "botao" + (chave === recomendado ? "" : " secundario") + (arq ? "" : " desativado");
    a.textContent = arq ? "Baixar" : "Em breve";
    if (arq) { a.href = arq.link; a.setAttribute("download", ""); }
    el.appendChild(a);
    caixa.appendChild(el);
  }
}

async function iniciar() {
  const principal = document.getElementById("botaoPrincipal");
  const versaoTexto = document.getElementById("versaoTexto");
  const status = document.getElementById("statusDownload");
  const outro = document.getElementById("outroSistema");
  const sistema = await detectarSistema();

  let info;
  try { info = await versaoPeloServidor(); }
  catch (_) {
    try { info = await versaoPeloGitHub(); }
    catch (e) { info = null; }
  }

  if (!info) {
    versaoTexto.textContent = "";
    status.innerHTML = `Não foi possível buscar os instaladores agora. Baixe direto pelo <a href="${RELEASES}">GitHub</a>.`;
    principal.href = RELEASES;
    montarCartoes({ arquivos: {} }, sistema.chave);
    return;
  }

  document.getElementById("linkReleases").href = info.pagina_releases || RELEASES;
  montarCartoes(info, sistema.chave);

  if (!info.disponivel) {
    versaoTexto.textContent = "Primeira versão em breve.";
    status.textContent = "Os instaladores ainda estão sendo publicados. Volte em breve.";
    principal.textContent = "Em breve";
    principal.classList.add("desativado");
    return;
  }

  const quando = dataBR(info.data);
  versaoTexto.textContent = `Versão ${info.versao}${quando ? " · " + quando : ""}`;
  status.innerHTML = `Versão ${info.versao}. <a href="${info.notas_url}">O que mudou</a>`;

  const arq = sistema.chave && info.arquivos[sistema.chave];
  if (arq) {
    principal.textContent = SISTEMAS[sistema.chave].botao;
    principal.href = arq.link;
    principal.setAttribute("download", "");
    outro.innerHTML = sistema.palpite && sistema.chave.startsWith("mac")
      ? 'Mac com outro processador? <a href="#baixar">Veja as outras versões</a>'
      : '<a href="#baixar">Outros sistemas</a>';
  } else if (sistema.celular) {
    outro.textContent = "O PhotoSearcher é para computador (Mac ou Windows). Abra esta página no seu computador para baixar.";
  }
}

iniciar();
