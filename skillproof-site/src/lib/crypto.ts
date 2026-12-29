import * as ed from '@noble/ed25519'
import type { SignedCard, SignedPayload } from './types'

// Helper: deterministic canonical JSON string (sorted keys)
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalize).join(',') + ']'
  }
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return (
    '{' +
    keys.map((k) => JSON.stringify(k) + ':' + canonicalize(obj[k])).join(',') +
    '}'
  )
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim()
  if (clean.length % 2 !== 0) {
    throw new Error('Invalid hex string length')
  }
  const out = new Uint8Array(clean.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  return bytesToHex(new Uint8Array(hashBuffer))
}

export function randomSaltHex(byteLength = 12): string {
  const arr = new Uint8Array(byteLength)
  crypto.getRandomValues(arr)
  return bytesToHex(arr)
}

export async function commitField(value: string, salt: string): Promise<string> {
  return sha256Hex(`${value}|${salt}`)
}

// Create a demo Ed25519 keypair in-browser using @noble/ed25519
export async function generateDemoKeypair(): Promise<{
  privateKey: Uint8Array
  publicKey: Uint8Array
  publicKeyHex: string
  keyId: string
}> {
  const privateKey = ed.utils.randomSecretKey()
  const publicKey = await ed.getPublicKeyAsync(privateKey)
  const publicKeyHex = bytesToHex(publicKey)
  const keyId = `demo-ed25519-${publicKeyHex.slice(0, 10)}`
  return { privateKey, publicKey, publicKeyHex, keyId }
}

export async function signPayload(
  payload: SignedPayload,
  privateKey: Uint8Array,
): Promise<string> {
  const msgBytes = new TextEncoder().encode(canonicalize(payload))
  const sig = await ed.signAsync(msgBytes, privateKey)
  return bytesToHex(sig)
}

export async function verifyCardSignature(card: SignedCard): Promise<{
  valid: boolean
  elapsedMs: number
  payloadHash: string
  error?: string
}> {
  const t0 = performance.now()
  try {
    const canonical = canonicalize(card.payload)
    const msgBytes = new TextEncoder().encode(canonical)
    const payloadHash = await sha256Hex(canonical)
    const sigBytes = hexToBytes(card.signature_hex)
    const pubBytes = hexToBytes(card.public_key_hex)
    const valid = await ed.verifyAsync(sigBytes, msgBytes, pubBytes)
    const elapsedMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)))
    return { valid, elapsedMs, payloadHash }
  } catch (err) {
    const elapsedMs = Math.max(0.1, Number((performance.now() - t0).toFixed(2)))
    return {
      valid: false,
      elapsedMs,
      payloadHash: 'invalid',
      error: err instanceof Error ? err.message : 'Verification error',
    }
  }
}

export async function verifyDisclosure(
  value: string,
  salt: string,
  expectedHash: string,
): Promise<boolean> {
  const computed = await commitField(value, salt)
  return computed === expectedHash
}
