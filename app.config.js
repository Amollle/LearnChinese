/**
 * Everything about the app is still configured in app.json. This file only
 * adds one thing on top, and only when it is asked for.
 *
 * A website served from https://<user>.github.io/LearnChineseWeb/ does not sit
 * at the root of the domain, so the built page has to know the folder it lives
 * in or every script and picture it asks for comes back missing. Expo calls
 * that `experiments.baseUrl`.
 *
 * It is set here from an environment variable rather than written into
 * app.json, because it is true of the website and not of the phone app. Run
 * anything without WEB_BASE_URL set — which is every normal `expo start` and
 * every build for iOS or Android — and this file hands back app.json exactly
 * as it was. Only scripts/publish-web.sh sets it.
 */
module.exports = ({ config }) => {
  const baseUrl = process.env.WEB_BASE_URL;
  if (!baseUrl) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl } };
};
