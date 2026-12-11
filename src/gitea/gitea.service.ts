import { Injectable, Logger } from "@nestjs/common";

/** Outcome of provisioning a project's Gitea repos, returned to the frontend so
 *  it can tell the user exactly what happened (created / failed / Gitea down). */
export interface GiteaProvisionResult {
  /** Whether GITEA_URL / GITEA_ORG / GITEA_TOKEN are all set. */
  configured: boolean;
  /** Whether Gitea actually responded (false = unreachable / timed out). */
  reachable: boolean;
  /** Repo names Gitea confirmed created. */
  created: string[];
  /** Repos that could not be created, with a short reason. */
  failed: { name: string; reason: string }[];
  /** One-line summary suitable for a toast. */
  message: string;
}

/** Strip an accidental inline "# comment", surrounding whitespace, and a
 *  trailing slash from an env value (Render keeps the whole line verbatim). */
function cleanEnvUrl(v: string | undefined): string {
  if (!v) return "";
  return v.split("#")[0].trim().replace(/\/+$/, "");
}

const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Creates the Gitea repositories for a new project, following the house naming
 * format `P-{code}-{SW|VI}-{project-name}-{Frontend|Backend|Algorithm}`:
 *   Software → "-SW-…-Frontend" and "-SW-…-Backend"
 *   Vision   → "-VI-…-Algorithm"
 * (Automation projects get no repo, by request.)
 *
 * Provisioning is best-effort and never throws: ProjectsService creates the
 * project first and then asks this service to make the repos, so Gitea being
 * down means "project created, repos not" — reported back, not an error.
 */
@Injectable()
export class GiteaService {
  private readonly logger = new Logger(GiteaService.name);
  private readonly baseUrl = cleanEnvUrl(process.env.GITEA_URL);
  private readonly org = cleanEnvUrl(process.env.GITEA_ORG);
  private readonly token = (process.env.GITEA_TOKEN ?? "").trim();

  private get configured(): boolean {
    return !!(this.baseUrl && this.org && this.token);
  }

  /** Project name → repo-safe slug: any run of non-alphanumerics becomes a
   *  single hyphen, with leading/trailing hyphens trimmed. Casing is preserved
   *  (e.g. "AI Based Visual PDI" → "AI-Based-Visual-PDI"). */
  private slug(name: string): string {
    return name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  /** The repo names a project should get, per its disciplines. Public so it can
   *  be unit-tested without touching the network. */
  buildRepoNames(code: string, name: string, disciplines: string[]): string[] {
    const c = code.trim();
    const slug = this.slug(name);
    const repos: string[] = [];
    if (disciplines.includes("Software")) {
      repos.push(`P-${c}-SW-${slug}-Frontend`, `P-${c}-SW-${slug}-Backend`);
    }
    if (disciplines.includes("Vision")) {
      repos.push(`P-${c}-VI-${slug}-Algorithm`);
    }
    return repos;
  }

  /** Full browser URL of a repo in the org, e.g. https://…/gitea/elansol/P-… */
  repoUrl(name: string): string {
    return `${this.baseUrl}/${this.org}/${name}`;
  }

  /** The {name, url} pairs for a project's repos — used to render links on the
   *  project page. Deterministic from code + name + disciplines (no network),
   *  so it works for projects created before repo-provisioning stored anything.
   *  Empty when Gitea's base URL/org aren't configured or there's no code. */
  repoLinks(code: string | null | undefined, name: string, disciplines: string[]): { name: string; url: string }[] {
    if (!code || !this.baseUrl || !this.org) return [];
    return this.buildRepoNames(code, name, disciplines).map(n => ({ name: n, url: this.repoUrl(n) }));
  }

  /** Whether a repo exists in the org: GET /repos/{org}/{name} → 200 yes, 404
   *  no. Returns null when Gitea isn't configured or can't be reached. */
  async repoExists(name: string): Promise<boolean | null> {
    if (!this.configured) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/repos/${this.org}/${name}`, {
        headers: { Authorization: `token ${this.token}` },
        signal: controller.signal,
      });
      if (res.status === 200) return true;
      if (res.status === 404) return false;
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Each of a project's expected repos with a live exists flag (true/false, or
   *  null = couldn't determine). Used to show created/not-created on the UI. */
  async repoStatus(code: string | null | undefined, name: string, disciplines: string[]): Promise<{ name: string; url: string; exists: boolean | null }[]> {
    const links = this.repoLinks(code, name, disciplines);
    return Promise.all(links.map(async (l) => ({ ...l, exists: await this.repoExists(l.name) })));
  }

  async createProjectRepos(code: string | null | undefined, name: string, disciplines: string[]): Promise<GiteaProvisionResult> {
    const names = code ? this.buildRepoNames(code, name, disciplines) : [];

    if (!this.configured) {
      return {
        configured: false, reachable: false, created: [], failed: [],
        message: "Gitea is not configured on the server — no repositories were created.",
      };
    }
    if (names.length === 0) {
      return {
        configured: true, reachable: true, created: [], failed: [],
        message: code
          ? "No Software or Vision discipline selected — no repositories to create."
          : "No project code provided — no repositories were created.",
      };
    }

    const created: string[] = [];
    const failed: { name: string; reason: string }[] = [];

    for (let i = 0; i < names.length; i++) {
      const repo = names[i];
      try {
        const res = await this.createRepo(repo, name, code as string);
        if (res.ok) {
          created.push(repo);
        } else if (res.status === 409) {
          failed.push({ name: repo, reason: "already exists" });
        } else {
          const body = await res.text().catch(() => "");
          this.logger.warn(`Gitea repo "${repo}" failed: HTTP ${res.status} ${body.slice(0, 200)}`);
          failed.push({ name: repo, reason: `HTTP ${res.status}` });
        }
      } catch (err) {
        // Network error or timeout = Gitea is unreachable. The remaining repos
        // would fail the same way, so stop and report the project-created-but-
        // repos-not state the user asked for.
        this.logger.error(`Gitea unreachable while creating "${repo}": ${String(err)}`);
        for (let j = i; j < names.length; j++) failed.push({ name: names[j], reason: "Gitea unreachable" });
        return {
          configured: true, reachable: false, created, failed,
          message: created.length
            ? `Gitea became unreachable — created ${created.length} repo(s); the rest were not created.`
            : "Gitea is unreachable — the project was created but its repositories were not.",
        };
      }
    }

    return { configured: true, reachable: true, created, failed, message: this.summary(created, failed) };
  }

  private summary(created: string[], failed: { name: string; reason: string }[]): string {
    if (!failed.length) return `Created ${created.length} Gitea repository(ies).`;
    const detail = failed.map(f => `${f.name} (${f.reason})`).join(", ");
    return created.length
      ? `Created ${created.length} repo(s); ${failed.length} failed: ${detail}.`
      : `Repositories could not be created: ${detail}.`;
  }

  private async createRepo(repo: string, projectName: string, code: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await fetch(`${this.baseUrl}/api/v1/orgs/${this.org}/repos`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `token ${this.token}`,
        },
        body: JSON.stringify({
          name: repo,
          private: true,
          auto_init: true,
          description: `${projectName} — ${code} (auto-created by Converge)`,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
