import { Octokit } from "@octokit/rest";

const token = process.env.GITHUB_TOKEN;

if (!token) {
  throw new Error("GITHUB_TOKEN is not configured");
}

export const octokit = new Octokit({
  auth: token,
  userAgent: "ImpactGraph",
});

export function parseGitHubUrl(input: string) {
  let url: URL;

  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("Invalid URL");
  }

  if (
    url.hostname !== "github.com" &&
    url.hostname !== "www.github.com"
  ) {
    throw new Error("URL must be a GitHub repository URL");
  }

  const parts = url.pathname
    .split("/")
    .filter(Boolean)
    .map((part) => part.replace(/\.git$/, ""));

  if (parts.length !== 2) {
    throw new Error(
      "URL must look like https://github.com/owner/repository"
    );
  }

  const [owner, repo] = parts;

  return {
    owner,
    repo,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

export async function getGitHubRepository(
  owner: string,
  repo: string
) {
  const response = await octokit.rest.repos.get({
    owner,
    repo,
  });

  return response.data;
}