import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const KEY_LEN = 64;

/**
 * 비밀번호 해시. `scrypt$<salt>$<hash>` (base64url).
 *
 * scrypt 는 Node 에 들어 있고, 일부러 느리고 메모리를 먹게 만든 함수라 해시가 새어도
 * 대입이 비싸다. 앞에 `scrypt$` 를 붙여둔 건 나중에 방식을 바꿀 때 옛 행을 가르기 위해서다.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LEN);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const got = await scryptAsync(password, Buffer.from(salt, 'base64url'), expected.length);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/**
 * **없는 이메일에도 같은 시간을 쓴다.** 안 그러면 "이메일이 없으면 즉시, 있으면 수십 ms"
 * 로 응답 시간만 보고 가입된 이메일을 골라낼 수 있다.
 */
const DUMMY = hashPassword('timing-equalizer');
export async function burnPasswordCheck(password: string): Promise<void> {
  await verifyPassword(password, await DUMMY);
}
