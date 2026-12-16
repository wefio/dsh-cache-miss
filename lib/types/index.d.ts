/** Host-half entry: the model-facing `session_economics` tool plus the
 * whole-session timeline projection the browser calculator reads. The rest of
 * the plugin (cache-miss line, settings page, economics service) is
 * browser-only. */
import type { Context } from '@deepseek-ai/cordis';
export declare const name = "dsh-cache-miss";
/** The host half registers into a tool registry it includes with `ctx.tools`,
 * and reads `agents` to add the economics tool to one Agent on demand; the
 * browser half declares its own inject list in `src/client/index.tsx`. */
export declare const inject: string[];
export declare function apply(ctx: Context): void;
