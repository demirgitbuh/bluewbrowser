/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* globals pref, locked */

// PacBWeb defaults, included at the end of browser/app/profile/firefox.js.
// The privacy profiles in PrivacyProfiles.sys.mjs build on these values.

pref("app.feedback.baseURL", "https://github.com/demirgitbuh/pacbweb/issues");
pref("pacbweb.help.url", "https://github.com/demirgitbuh/pacbweb#readme");
pref(
  "browser.backup.template.fallback-download.release",
  "https://github.com/demirgitbuh/pacbweb/releases"
);

// Telemetry, studies and remote messages
pref("datareporting.healthreport.uploadEnabled", false, locked);
pref("datareporting.policy.dataSubmissionEnabled", false, locked);
pref("datareporting.usage.uploadEnabled", false, locked);
pref("toolkit.telemetry.unified", false, locked);
pref("toolkit.telemetry.server", "", locked);
pref("toolkit.telemetry.archive.enabled", false, locked);
pref("toolkit.telemetry.newProfilePing.enabled", false, locked);
pref("toolkit.telemetry.shutdownPingSender.enabled", false, locked);
pref("toolkit.telemetry.updatePing.enabled", false, locked);
pref("toolkit.telemetry.bhrPing.enabled", false, locked);
pref("toolkit.telemetry.firstShutdownPing.enabled", false, locked);
pref("browser.newtabpage.activity-stream.telemetry", false, locked);
pref("browser.search.serpEventTelemetryCategorization.enabled", false, locked);
pref("app.normandy.enabled", false, locked);
pref("app.normandy.api_url", "", locked);
pref("app.shield.optoutstudies.enabled", false, locked);
pref("nimbus.rollouts.enabled", false, locked);
pref("default-browser-agent.enabled", false, locked);
pref("extensions.systemAddon.update.enabled", false, locked);
pref("extensions.systemAddon.update.url", "", locked);
pref("browser.newtabpage.trainhopAddon.xpiBaseURL", "", locked);
pref("browser.aboutwelcome.enabled", false);
pref("browser.uitour.enabled", false, locked);
pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.addons", false);
pref(
  "browser.newtabpage.activity-stream.asrouter.userprefs.cfr.features",
  false
);
pref("browser.newtabpage.activity-stream.asrouter.providers.cfr", "null");
pref(
  "browser.newtabpage.activity-stream.asrouter.providers.message-groups",
  "null"
);
pref(
  "browser.newtabpage.activity-stream.asrouter.providers.messaging-experiments",
  "null"
);

// Crash reports and reports about broken sites stay on this computer.
pref("browser.crashReports.unsubmittedCheck.enabled", false, locked);
pref("browser.crashReports.unsubmittedCheck.autoSubmit2", false, locked);
pref("ui.new-webcompat-reporter.enabled", false, locked);
pref("browser.preferences.experimental.hidden", true);
pref("browser.tabs.crashReporting.sendReport", false, locked);
pref("breakpad.reportURL", "", locked);

// Mozilla accounts and services
pref("sidebar.verticalTabs.dragToPinPromo.dismissed", true);
pref("identity.fxaccounts.enabled", false, locked);
pref("identity.fxaccounts.toolbar.enabled", false, locked);
pref("signon.firefoxRelay.feature", "disabled", locked);
pref("signon.management.page.breach-alerts.enabled", false);
pref("browser.contentblocking.report.lockwise.enabled", false);
pref("browser.contentblocking.report.monitor.enabled", false, locked);
pref("browser.contentblocking.report.show_mobile_app", false, locked);
pref("browser.contentblocking.report.hide_vpn_banner", true, locked);
pref("browser.referrals.enabled", false, locked);
pref("browser.preferences.moreFromMozilla", false, locked);
pref("browser.vpn_promo.enabled", false, locked);
pref("browser.ipProtection.enabled", false, locked);
pref("browser.discovery.enabled", false);
pref("extensions.htmlaboutaddons.recommendations.enabled", false);
pref("extensions.getAddons.showPane", false);

// Sponsored and remote content
pref("browser.newtabpage.activity-stream.showSponsored", false, locked);
pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false, locked);
pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
pref("browser.newtabpage.activity-stream.feeds.system.topstories", false);
pref("browser.newtabpage.activity-stream.showWeather", false);
pref(
  "browser.newtabpage.activity-stream.unifiedAds.tiles.enabled",
  false,
  locked
);
pref(
  "browser.newtabpage.activity-stream.unifiedAds.spocs.enabled",
  false,
  locked
);
pref("browser.newtabpage.activity-stream.unifiedAds.endpoint", "", locked);
pref("browser.topsites.contile.enabled", false, locked);
pref("browser.topsites.contile.endpoint", "", locked);
pref("browser.topsites.useRemoteSetting", false, locked);

// Search. An empty browser.search.appDefaultEngine keeps Mozilla's defaults and
// partner codes, as the upstream tests expect.
pref("browser.search.appDefaultEngine", "ddg");
pref("browser.search.suggest.enabled", false);
pref("browser.urlbar.suggest.searches", false);
pref("browser.urlbar.quicksuggest.enabled", false, locked);
pref("browser.urlbar.quicksuggest.online.enabled", false, locked);
pref("browser.urlbar.merino.endpointURL", "", locked);
pref("browser.urlbar.merino.ohttpConfigURL", "", locked);
pref("browser.urlbar.trending.featureGate", false);
pref("browser.urlbar.weather.featureGate", false, locked);

// AI features. On-device page translation is the only exception.
pref("browser.ai.control.default", "blocked", locked);
pref("browser.ai.control.pdfjsAltText", "blocked", locked);
pref("browser.ai.control.smartTabGroups", "blocked", locked);
pref("browser.ai.control.linkPreviewKeyPoints", "blocked", locked);
pref("browser.ai.control.sidebarChatbot", "blocked", locked);
pref("browser.ai.control.smartWindow", "blocked", locked);
pref("browser.ai.control.speechRecognition", "blocked", locked);
pref("browser.ai.control.generatedWidgets", "blocked", locked);
pref("browser.ai.control.translations", "enabled");
pref("browser.preferences.aiControls", false, locked);
pref("browser.ml.enable", false, locked);
pref("browser.ml.chat.enabled", false, locked);
pref("browser.ml.chat.menu", false, locked);
pref("browser.ml.chat.page", false, locked);
pref("browser.ml.chat.sidebar", false, locked);
pref("browser.ml.linkPreview.enabled", false, locked);
pref("browser.tabs.groups.smart.enabled", false, locked);
pref("browser.tabs.groups.smart.userEnabled", false, locked);
pref("browser.smartwindow.enabled", false, locked);
pref("extensions.ml.enabled", false, locked);
pref("pdfjs.enableAltText", false, locked);

// Google Safe Browsing needs an API key and contacts Google.
// uBlock Origin's lists block malicious sites instead.
// The settings page explains this choice itself.
pref("browser.preferences.config_warning.warningSafeBrowsing.dismissed", true);
pref("browser.safebrowsing.malware.enabled", false, locked);
pref("browser.safebrowsing.phishing.enabled", false, locked);
pref("browser.safebrowsing.blockedURIs.enabled", false, locked);
pref("browser.safebrowsing.downloads.enabled", false, locked);
pref("browser.safebrowsing.downloads.remote.enabled", false, locked);
pref("browser.safebrowsing.downloads.remote.url", "", locked);
pref("browser.safebrowsing.provider.google.updateURL", "", locked);
pref("browser.safebrowsing.provider.google.gethashURL", "", locked);
pref("browser.safebrowsing.provider.google4.updateURL", "", locked);
pref("browser.safebrowsing.provider.google4.gethashURL", "", locked);
pref("browser.safebrowsing.provider.google5.enabled", false, locked);
pref("browser.safebrowsing.provider.google5.updateURL", "", locked);
pref("browser.safebrowsing.provider.google5.gethashURL", "", locked);

// Background connections
// FirstRun.sys.mjs turns this on once the setup is done. uBlock Origin is
// installed before that, which would look it up on addons.mozilla.org.
pref("extensions.getAddons.cache.enabled", false);
pref("network.captive-portal-service.enabled", false);
pref("network.connectivity-service.enabled", false);
pref("browser.region.network.url", "");
pref("browser.region.update.enabled", false);
pref("geo.provider.network.url", "");
pref("security.certerrors.mitm.priming.enabled", false);
// Connect to the push server only while a site has a push subscription.
pref("pacbweb.push.onDemand", true);
// OpenH264 comes from a Cisco server that is not on the allow list.
pref("media.gmp-gmpopenh264.enabled", false);

// Connections. Tracker protection is set by the privacy profile.
pref("dom.security.https_only_mode", true);
pref("dom.security.https_only_mode_send_http_background_request", false);
pref("privacy.globalprivacycontrol.enabled", true);
pref("media.peerconnection.ice.default_address_only", true);
pref("media.peerconnection.ice.proxy_only_if_behind_proxy", true);
pref("network.prefetch-next", false);
pref("network.dns.disablePrefetch", true);
pref("network.dns.disablePrefetchFromHTTPS", true);
pref("network.preconnect", false);
pref("network.http.speculative-parallel-limit", 0);
pref("browser.places.speculativeConnect.enabled", false);
pref("browser.urlbar.speculativeConnect.enabled", false);

// Site isolation cannot be turned off.
pref("fission.autostart", true, locked);

// Selected privacy profile: balanced, strict or maximum.
pref("pacbweb.privacy.profile", "balanced");

// Theme: dark, light, black or system. An empty accent is the default blue.
// The GTK theme would replace the PacBWeb palette.
pref("browser.theme.native-theme", false);
pref("pacbweb.theme.mode", "dark");
pref("pacbweb.theme.black", false);
pref("pacbweb.theme.accent", "");

pref("pacbweb.firstrun.done", false);

// The new tab page
pref("browser.startup.homepage.abouthome_cache.enabled", false);
pref("browser.newtabpage.activity-stream.feeds.system.topsites", true);
pref("pacbweb.newtab.clock", true);
pref("pacbweb.newtab.search", true);
pref("pacbweb.newtab.shortcuts", true);
pref("pacbweb.newtab.shortcuts.list", "[]");
pref("pacbweb.newtab.trackers", true);
pref("pacbweb.newtab.wallpaper", "none");

pref("pacbweb.vim.enabled", false);

// Downloads: 0 is no limit
pref("pacbweb.downloads.maxActive", 0);
pref("pacbweb.downloads.maxKilobytesPerSecond", 0);
pref("pacbweb.downloads.folderRules", "[]");

// How long a site in the sidebar runs after it is closed, -1 for no limit
pref("pacbweb.webPanels.sleepMinutes", 10);

// The icons to choose from are Firefox logos, which are not shipped.
pref("browser.shell.customIcon.enabled", false, locked);

// Import from other browsers. The name of this browser is not one of them.
pref("browser.migrate.pacbweb.enabled", false);
pref("browser.migrate.librewolf.enabled", true);
pref("browser.migrate.zen.enabled", true);

// Encrypted DNS is the user's choice (5 is off by choice), never a rollout.
pref("network.trr.mode", 5);
pref("doh-rollout.enabled", false, locked);
pref("doh-rollout.trr-selection.enabled", false, locked);
pref("doh-rollout.provider-steering.enabled", false, locked);
pref(
  "doh-rollout.provider-list",
  '[{"UIName":"Quad9","uri":"https://dns.quad9.net/dns-query"},{"UIName":"Mullvad","uri":"https://dns.mullvad.net/dns-query"}]'
);

// The panels of PacBWeb in the developer tools
pref("devtools.pacbweb-api.enabled", true);
pref("devtools.pacbweb-json.enabled", true);
pref("devtools.pacbweb-servers.enabled", true);
pref("devtools.pacbweb-screens.enabled", true);

// Unload tabs when memory runs low. The percentage of memory that is left then
// is only used on Linux; the 5 of Firefox are too late with 4 GB.
pref("browser.tabs.unloadOnLowMemory", true);
pref("browser.low_commit_space_threshold_percent", 10);

// Follow the language of the system instead of the language of the build.
pref("intl.locale.requested", "");
