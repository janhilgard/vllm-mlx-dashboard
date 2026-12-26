import { ServerConfig } from "@/types";

export const SERVERS: ServerConfig[] = [
  // ---- Všechny Splash instance běží od 6. 10. 2026 z buildu worktree ~/splash-next3 ----
  // (main 3c4166b + PR #295, #255, #253; hlásí /status active_requests); návrat: ~/splash-bench/*.bak-*.
  // ---- Splash (DFlash2), od 29. 9. 2026 primární engine pro Qwen3.6-35B ----
  // LaunchAgent ai.inco.splash, ~/splash-bench/splash-start.sh. Vyžaduje
  // bearer token: SPLASH_API_KEY v .env.local (čte se jen na serveru).
  // Od 4. 12. 2026 Qwen4-35B-A3B UD-Q6_K_XL (--ple-memory 512M) místo Qwen3.6 (slovo uživatele 4. 12. 2026);
  // port i modelId zůstávají: server ho dál hlásí pod jménem Qwen3.6 Q4, aby klienti nic neměnili.
  {
    id: "splash",
    name: "Splash · Qwen4-35B-A3B",
    short: "Qwen4 35B",
    modelId: "unsloth/Qwen3.6-35B-A3B-GGUF:UD-Q4_K_XL",
    port: 8001,
    framework: "splash",
    color: "#35b483",
    apiKeyEnv: "SPLASH_API_KEY",
    price: { input: 0.06, output: 0.36 },
    role: "primární 35B pro produkci crawlu (Qwen4-35B-A3B UD-Q6_K_XL, od 4. 12. 2026)",
  },
  // ---- Splash 27B ThinkingCap (:8002), od 6. 10. 2026: tool calling ----
  // LaunchAgent ai.inco.splash27b, ~/splash-bench/splash27b-start.sh. Od 8. 10. 2026 ThinkingCap Uncensored
  // Heretic (OS-Software GGUF Q6_K; do té doby bottlecapai Q4_K_M), draft DFlash2, text + obrázky,
  // --max-memory 36G (35B 52G + Flash-Next 136G + 27B 36G = 224G). Staré ID modelu server dál přijímá.
  // Vlastní id, aby se nemíchal s historií unsloth 27B (splash27b), vypnutého 2. 10. 2026.
  // Z monitoringu vyřazen 10. 12. 2026 na slovo uživatele (27B je pozastavený, :8002 neběží).
  // Obnovení = odkomentovat.
  // {
  //   id: "splashthinkingcap",
  //   name: "Splash · ThinkingCap 27B Heretic",
  //   modelId: "OS-Software/ThinkingCap-Qwen3.8-27B-Uncensored-Heretic-GGUF:Q6_K",
  //   port: 8002,
  //   framework: "splash",
  //   color: "#06b6d4",
  //   apiKeyEnv: "SPLASH_API_KEY",
  //   role: "tool calling (Qwen3.8-27B ThinkingCap Uncensored Heretic Q6_K, od 8. 10. 2026)",
  // },
  // ---- Splash Flash-Next, od 2. 10. 2026: Qwen3.8-Flash-Next s MTP, text + obrázky ----
  // LaunchAgent ai.inco.splashflashnext, ~/splash-bench/splash-flashnext-start.sh,
  // build z worktree ~/splash-flashnext (PR incoai/splash#253). Potřebuje ~118 GB.
  {
    id: "splashflashnext",
    name: "Splash · Qwen3.8-Flash-Next",
    short: "Flash-Next",
    modelId: "unsloth/Qwen3.8-Flash-Next-GGUF:UD-Q4_K_XL",
    port: 8003,
    framework: "splash",
    color: "#8a5ce6",
    apiKeyEnv: "SPLASH_API_KEY",
    price: { input: 0.15, output: 0.47, as: "Qwen3.8-Flash" },
    role: "druhý soudce, silný model codegenu a záloha za 35B (od 2. 10. 2026)",
  },
  // ---- TEST od 22. 11. 2026: Inkling 2 Mini (:8004), vlastní port do Splashe (upstream ho zatím neumí) ----
  // LaunchAgent ai.inco.splashinkling, ~/splash-bench/splash-inkling-start.sh, build z worktree ~/splash-inkling-v1
  // (větev inkling-v1: Splash 1.7.0 + v33 vrstvy + Inkling 2 Mini + DSpark draft + vision). Od 22. 11. 23:25 bartowski
  // Q6_K + DSpark Q8_0 + mmproj bf16, text i obrázky; od 23. 11. necenzurovaný Unbound Q6_K, --max-memory 90G (27B pozastaven),
  // DSpark s opravou sampled verify (inkling-v1 = 1c32d294). Na čas vypnutí odebrat (nebo zakomentovat).
  // Vypnuto 4. 12. 2026 na slovo uživatele (LaunchAgent bootout + disable; od 10:11 bez klientského provozu, CRM i
  // fakturace na Flash-Next :8003). Místo něj Qwen4 27B, až Qwen zveřejní váhy (ohlášen 22. 9. 2026, zatím nevyšel).
  // {
  //   id: "splashinkling",
  //   name: "Splash · Inkling 2 Mini (test)",
  //   modelId: "bartowski/nokeepai_Inkling-2-Mini-Unbound-GGUF:Q6_K",
  //   port: 8004,
  //   framework: "splash",
  //   color: "#ec4899",
  //   apiKeyEnv: "SPLASH_API_KEY",
  //   role: "test: Inkling 2 Mini Unbound Q6_K (necenzurovaný, 26B/3.4B aktivních), text i obrázky, DSpark draft (opravený, od 23. 11. 2026)",
  //   draft: "DSpark",
  // },
  // ---- TEST od 25. 12. 2026: Muse-Glimmer-1.5-30B Heretic UD-Q6_K_XL (:8004, do 26. 12. NVFP4), text, obrázky, PDF i video ----
  // Od večera 25. 12. OS-Software/Muse-Glimmer-1.5-30B-Uncensored-Heretic-GGUF; klienti dál používají i jméno unsloth níže.
  // ~/splash-bench/splash-muse-start.sh (není LaunchAgent; spouští tools/muse_start.sh, zastavuje tools/muse_stop.sh),
  // build z worktree ~/splash-next49 (Splash 1.9.2), --max-memory 48G. Na čas vypnutí odebrat (nebo zakomentovat).
  {
    id: "splashmuse",
    name: "Splash · Muse-Glimmer-1.5-30B",
    short: "Muse Glimmer",
    modelId: "unsloth/Muse-Glimmer-1.5-30B-GGUF:NVFP4",
    port: 8004,
    framework: "splash",
    color: "#4aa3ea",
    apiKeyEnv: "SPLASH_API_KEY",
    price: { input: 0.3, output: 1.2 },
    role: "necenzurovaná verze Heretic, Q6_K_XL (od 26. 12. 2026)",
  },
  // ---- oMLX: z monitoringu vyřazen 30. 9. 2026 (pokyn uživatele) ----
  // Nepoužívá se — zálohou i silným modelem je od 2. 10. Splash Flash-Next (:8003).
  // Obnovení = odkomentovat; karta, sampler i chat oMLX dál umí.
  // {
  //   id: "omlx",
  //   name: "oMLX",
  //   modelId: "Qwen3.6-35B-A3B-UD-MLX-4bit",
  //   port: 8000,
  //   framework: "omlx",
  //   color: "#f59e0b",
  //   role: "nepoužívá se — zálohou i silným modelem je od 30. 9. Splash 27B",
  // },

  // ---- Qwen3.6-35B / port 1237: služba zastavena 2026-08-19 (přechod na oMLX) ----
  // Konfigurace ponechána; obnovení = odkomentovat + plutil RunAtLoad true + launchctl load
  // {
  // id: "qwen36-mlx",
  // name: "Qwen3.6-35B-A3B",
  // modelId: "qwen3.6-35b",
  // port: 1237,
  // framework: "vllm-mlx",
  // color: "#8b5cf6",
  // },

  // ---- Qwen3.8-27B / port 1236: služba zastavena 2026-08-17 na pokyn ----
  // Konfigurace ponechána beze změny; obnovení = odkomentovat a
  // launchctl load ~/Library/LaunchAgents/com.qwen38-27b-mlx.server.plist
  // {
  // id: "qwen38-27b-mlx",
  // name: "Qwen3.8-27B-MTP",
  // modelId: "qwen3.8-27b",
  // port: 1236,
  // framework: "vllm-mlx",
  // color: "#06b6d4",
  // },

];

/** A server's name without its engine, for places that name the engine once or not at all. */
export const modelName = (c: ServerConfig) => c.name.replace(/^Splash · /, "");
/** The shortest name that still tells the servers apart: tables, chart keys. */
export const shortName = (c: ServerConfig) => c.short ?? modelName(c);
export const shortNameOf = (id: string) => {
  const c = SERVERS.find((s) => s.id === id);
  return c ? shortName(c) : id;
};
