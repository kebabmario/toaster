"use client";

import { useEffect, useRef, useState } from "react";
import { runTest, SLOW_MBPS } from "../lib/speedtest.mjs";
import { createWires } from "./wires.mjs";

const PHASES = {
  download: { result: "download", unit: "Mbps", status: "Testing download" },
  latency: { result: "latencyIdle", unit: "ms", status: "Measuring latency" },
  loaded: { result: "latencyLoaded", unit: "ms", status: "Measuring latency under load" },
  upload: { result: "upload", unit: "Mbps", status: "Testing upload" },
};

export default function SpeedTest() {
  const [runId, setRunId] = useState(0);
  // The key remounts Run, which resets its state and aborts the previous test.
  return <Run key={runId} onRestart={() => setRunId((n) => n + 1)} />;
}

function Run({ onRestart }) {
  const [phase, setPhase] = useState("download");
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState({});
  const canvas = useRef(null);
  const number = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    let unit = "Mbps";
    let download = 0;
    const wires = createWires(canvas.current, (value) => {
      number.current.textContent = format(value, unit);
    });

    const enter = (next) => {
      unit = PHASES[next]?.unit ?? "Mbps";
      setPhase(next);
      setProgress(0);
      wires.setPhase(next);
      if (next === "done") wires.setNumber(download);
    };

    runTest({
      signal: controller.signal,
      onPhase: enter,
      onLive: (value, done) => {
        wires.sample(value, done);
        setProgress(done);
      },
      onResult: (partial) => {
        download = partial.download ?? download;
        setResults((r) => ({ ...r, ...partial }));
      },
    }).catch((err) => {
      if (controller.signal.aborted) return;
      console.error(err);
      enter("failed");
    });

    return () => {
      controller.abort();
      wires.destroy();
    };
  }, []);

  const failed = phase === "failed";
  const finished = failed || phase === "done";
  const status = failed
    ? "The test could not reach Cloudflare. Check your connection, then run it again."
    : phase === "done"
      ? verdict(results.download)
      : PHASES[phase].status;

  return (
    <div className="page">
      <header className="top">
        <span className="mark">
          toaster
          <Logo />
        </span>
        <a href="https://github.com/kebabmario/toaster" target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
      </header>

      <main>
        <div className="ring">
          <canvas ref={canvas} aria-hidden="true" />
          <div className="center">
            <span className="number" ref={number} aria-hidden="true">
              0.0
            </span>
            <span className="unit" key={phase} aria-hidden="true">
              {failed ? "No result" : phase === "done" ? "Mbps download" : PHASES[phase].unit}
            </span>
            <button type="button" className={finished ? "run is-ready" : "run"} onClick={onRestart}>
              {finished ? "Run again" : "Restart"}
            </button>
          </div>
        </div>

        <p className="status" role="status">
          <span key={status}>{status}</span>
        </p>

        <dl className="results">
          <Result label="Download" name="download" {...{ phase, progress, results }} />
          <Result label="Latency" name="latency" {...{ phase, progress, results }} />
          <Result label="Latency under load" name="loaded" {...{ phase, progress, results }} />
          <Result label="Upload" name="upload" {...{ phase, progress, results }} />
        </dl>
      </main>

      <footer className="bottom">
        <dl className="connection">
          <Fact label="IP address" value={results.ip} />
          <Fact label="Provider" value={results.isp} />
          <Fact label="Cloudflare edge" value={results.edge} />
          <Fact label="Location" value={results.location} />
        </dl>
        <a className="credit" href="https://www.cloudflare.com/" target="_blank" rel="noopener noreferrer">
          <img src="/cloudflare.webp" alt="" height="14" />
          Powered by Cloudflare
        </a>
      </footer>
    </div>
  );
}

function format(value, unit) {
  return value.toFixed(unit === "ms" || value >= 99.95 ? 0 : 1);
}

function verdict(mbps) {
  if (mbps <= 10) return "Fine for email and music. Video may stall. Try moving closer to your router.";
  if (mbps <= SLOW_MBPS) return "Fine for HD video on a screen or two. A wired connection may be faster.";
  if (mbps <= 200) return "Plenty for 4K video on a few screens at once.";
  return "Plenty for 4K video, games and big downloads all at once.";
}

function Result({ label, name, phase, progress, results }) {
  const { result, unit } = PHASES[name];
  const value = results[result];
  const known = value != null;
  const active = phase === name;
  return (
    <div className={active ? "result is-active" : "result"}>
      <span className="bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${known ? 1 : active ? progress : 0})` }} />
      </span>
      <dt>{label}</dt>
      <dd key={known ? "known" : "empty"} className={known ? "lands" : "empty"}>
        {!known ? "–" : value > 0 ? format(value, unit) : "n/a"}
        {value > 0 && <small>{unit}</small>}
      </dd>
    </div>
  );
}

function Fact({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd key={value ?? ""} className={value ? "arrives" : "empty"}>
        {value ?? "–"}
      </dd>
    </div>
  );
}

// Toaster with a slice popping up. Same drawing as app/icon.svg, minus the background.
function Logo() {
  return (
    <svg className="logo" viewBox="4 3 24 25" aria-hidden="true">
      <path
        className="logo-slice"
        d="M11 17V9C9 8.5 8.5 7 8.5 6C8.5 4 10 3 12 3H20C22 3 23.5 4 23.5 6C23.5 7 23 8.5 21 9V17Z"
        fill="var(--yellow)"
      />
      <rect x="4" y="13" width="24" height="15" rx="4.5" fill="currentColor" />
      <circle cx="22" cy="21" r="2" fill="var(--navy)" />
    </svg>
  );
}
