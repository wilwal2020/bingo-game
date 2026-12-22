#!/usr/bin/env node
// Generate sound effects for the bingo site with the ElevenLabs Sound Effects API.
//
//   node tools/sfx.mjs "short bright UI click, wooden" --name click_wood
//   node tools/sfx.mjs "big brass fanfare, bingo win" --name win --duration 3 --variants 3
//
// Files land in Sounds/ (mp3 by default). Every request is appended to
// tools/sfx-log.jsonl so a sound can be regenerated or tweaked later.
//
// API key: read from the ELEVENLABS_API_KEY environment variable, or from the
// file ~/.elevenlabs_api_key. It is deliberately NOT kept in this folder,
// because this folder is pushed to GitHub and served as the website.
//
// Options:
//   --name <file>        output file name without extension (required unless --dry-run)
//   --duration <sec>     0.5–30; omit to let ElevenLabs pick
//   --influence <0..1>   how literally to follow the prompt (API default 0.3)
//   --loop               make a seamlessly looping sound
//   --variants <n>       generate n takes: name_1, name_2, … (default 1)
//   --format <fmt>       mp3_44100_128 (default), wav_44100 (needs Pro plan),
//                        wav_22050, wav_24000, wav_48000, mp3_44100_192, …
//   --model <id>         eleven_text_to_sound_v2 (default) or eleven_text_to_sound_v3
//   --out <dir>          output folder (default Sounds)
//   --force              overwrite existing files
//   --dry-run            print what would be sent, call nothing

import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const API_URL = 'https://api.elevenlabs.io/v1/sound-generation';
const KEY_FILE = join(homedir(), '.elevenlabs_api_key');

function fail(msg) {
    console.error(`sfx: ${msg}`);
    process.exit(1);
}

function parseArgs(argv) {
    const opts = { variants: 1, format: 'mp3_44100_128', out: 'Sounds', prompt: [] };
    const flags = new Set(['loop', 'force', 'dry-run', 'help']);
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith('--')) { opts.prompt.push(a); continue; }
        const key = a.slice(2);
        if (flags.has(key)) { opts[key] = true; continue; }
        const val = argv[++i];
        if (val === undefined) fail(`${a} needs a value`);
        opts[key] = val;
    }
    opts.prompt = opts.prompt.join(' ').trim();
    return opts;
}

function readKey() {
    const fromEnv = (process.env.ELEVENLABS_API_KEY || '').trim();
    if (fromEnv) return fromEnv;
    if (existsSync(KEY_FILE)) {
        // Strip a BOM and whitespace that Windows editors / Set-Content may add.
        const k = readFileSync(KEY_FILE, 'utf8').replace(/^﻿/, '').trim();
        if (k) return k;
    }
    return null;
}

function extFor(format) {
    if (format.startsWith('mp3_')) return 'mp3';
    if (format.startsWith('wav_')) return 'wav';
    if (format.startsWith('opus_')) return 'opus';
    fail(`unsupported --format "${format}" (use an mp3_*, wav_* or opus_* format)`);
}

function safeName(name) {
    const n = String(name).trim().replace(/\.(mp3|wav|opus)$/i, '').replace(/[^\w.-]+/g, '_');
    if (!n) fail('--name is empty after cleaning');
    return n;
}

async function generate(key, body, format) {
    const url = `${API_URL}?output_format=${encodeURIComponent(format)}`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/*' },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        let detail = await res.text();
        try { detail = JSON.stringify(JSON.parse(detail).detail ?? JSON.parse(detail)); } catch { /* keep text */ }
        const hint = res.status === 401 ? ' (API key missing, wrong, or lacks Sound Effects permission)'
            : res.status === 403 && format.includes('44100') && !format.startsWith('mp3')
                ? ' (44.1 kHz wav needs a Pro plan; try --format wav_22050 or the mp3 default)'
                : '';
        throw new Error(`HTTP ${res.status}${hint}: ${detail}`);
    }
    return Buffer.from(await res.arrayBuffer());
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help || !opts.prompt) {
        const src = readFileSync(fileURLToPath(import.meta.url), 'utf8');
        console.log(src.split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'));
        process.exit(opts.help ? 0 : 1);
    }

    const body = { text: opts.prompt };
    if (opts.duration !== undefined) {
        const d = Number(opts.duration);
        if (!(d >= 0.5 && d <= 30)) fail('--duration must be between 0.5 and 30');
        body.duration_seconds = d;
    }
    if (opts.influence !== undefined) {
        const p = Number(opts.influence);
        if (!(p >= 0 && p <= 1)) fail('--influence must be between 0 and 1');
        body.prompt_influence = p;
    }
    if (opts.loop) body.loop = true;
    if (opts.model) body.model_id = opts.model;

    const variants = Math.max(1, Math.min(10, parseInt(opts.variants, 10) || 1));
    const ext = extFor(opts.format);
    const outDir = resolve(ROOT, opts.out);
    const base = opts.name ? safeName(opts.name) : 'sfx';
    const targets = Array.from({ length: variants }, (_, i) =>
        join(outDir, variants > 1 ? `${base}_${i + 1}.${ext}` : `${base}.${ext}`));

    if (opts['dry-run']) {
        console.log(JSON.stringify({ url: `${API_URL}?output_format=${opts.format}`, body,
            files: targets.map(t => relative(ROOT, t)), key: readKey() ? 'found' : 'MISSING' }, null, 2));
        return;
    }

    if (!opts.name) fail('--name is required');
    const clash = targets.filter(existsSync);
    if (clash.length && !opts.force) fail(`already exists (use --force): ${clash.map(t => relative(ROOT, t)).join(', ')}`);

    const key = readKey();
    if (!key) fail(`no API key. Set ELEVENLABS_API_KEY or put the key in ${KEY_FILE}`);

    mkdirSync(outDir, { recursive: true });
    let failed = 0;
    for (const file of targets) {
        try {
            const audio = await generate(key, body, opts.format);
            writeFileSync(file, audio);
            appendFileSync(join(ROOT, 'tools', 'sfx-log.jsonl'), JSON.stringify({
                at: new Date().toISOString(), file: relative(ROOT, file).replace(/\\/g, '/'),
                format: opts.format, ...body,
            }) + '\n');
            console.log(`saved ${relative(ROOT, file)} (${(audio.length / 1024).toFixed(1)} KB)`);
        } catch (e) {
            failed++;
            console.error(`sfx: ${relative(ROOT, file)} failed: ${e.message}`);
            if (/HTTP 4(01|03|22)/.test(e.message)) break; // same error for every take
        }
    }
    // exitCode, not process.exit(): exiting while fetch's sockets are still
    // closing trips a libuv assertion on Windows.
    if (failed) process.exitCode = 1;
}

main().catch(e => { console.error(`sfx: ${e.message}`); process.exitCode = 1; });
