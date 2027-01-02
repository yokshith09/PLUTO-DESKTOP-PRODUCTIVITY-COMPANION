// Lays out Pluto's Microsoft Store package (MSIX): the program, its characters, the tile pictures
// and the manifest. Windows' own MakeAppx turns the folder into the package
// (.github/workflows/store.yml; desktop-pet-docs/MICROSOFT_STORE.md).
//
//   node scripts/store/package.mjs <pluto.exe> <pictures folder> <empty output folder> [version]
//
// Who publishes it comes from Partner Center, through these variables. Without them the package is
// a test one that only installs next to a throwaway certificate.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(import.meta.dirname, "../..");
/** Also in src-tauri/src/store.rs; the test compares them. */
export const ALIAS = "pluto-desktop.exe";
export const STARTUP_TASK = "PlutoAtLogin";
const PICTURES = ["StoreLogo.png", "Square44x44Logo.png", "Square150x150Logo.png"];

export const TEST_IDENTITY = { name: "Pluto.Test", publisher: "CN=Pluto Test", publisherName: "Pluto Test", displayName: "Pluto" };

export function identity(env) {
  const given = { name: env.STORE_IDENTITY_NAME, publisher: env.STORE_PUBLISHER, publisherName: env.STORE_PUBLISHER_NAME, displayName: env.STORE_DISPLAY_NAME };
  const filled = Object.values(given).filter(Boolean).length;
  if (filled === 0) return TEST_IDENTITY;
  if (filled < 4) throw new Error("Fill in all four: STORE_IDENTITY_NAME, STORE_PUBLISHER, STORE_PUBLISHER_NAME and STORE_DISPLAY_NAME (Partner Center, Product identity).");
  return given;
}

/** The Store refuses a version that starts with 0 and keeps the fourth number for itself, so the
 *  first one is always one higher there: 0.7.4 is 1.7.4.0, and 1.0.0 will be 2.0.0.0. */
export function storeVersion(version) {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)?.slice(1).map(Number);
  if (!parts || parts.some((n) => n > 65_534)) throw new Error(`"${version}" is not a version like 0.8.0`);
  return `${parts[0] + 1}.${parts[1]}.${parts[2]}.0`;
}

const xml = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function manifest({ version, description, who }) {
  return `<?xml version="1.0" encoding="utf-8"?>
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:uap3="http://schemas.microsoft.com/appx/manifest/uap/windows10/3"
  xmlns:desktop="http://schemas.microsoft.com/appx/manifest/desktop/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap uap3 desktop rescap">
  <Identity Name="${xml(who.name)}" Publisher="${xml(who.publisher)}" Version="${storeVersion(version)}" ProcessorArchitecture="x64" />
  <Properties>
    <DisplayName>${xml(who.displayName)}</DisplayName>
    <PublisherDisplayName>${xml(who.publisherName)}</PublisherDisplayName>
    <Logo>Assets\\StoreLogo.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>
  <Resources>
    <Resource Language="en-us" />
  </Resources>
  <Applications>
    <Application Id="Pluto" Executable="pluto.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="${xml(who.displayName)}" Description="${xml(description)}" BackgroundColor="transparent" Square150x150Logo="Assets\\Square150x150Logo.png" Square44x44Logo="Assets\\Square44x44Logo.png" />
      <Extensions>
        <uap3:Extension Category="windows.appExecutionAlias" Executable="pluto.exe" EntryPoint="Windows.FullTrustApplication">
          <uap3:AppExecutionAlias>
            <desktop:ExecutionAlias Alias="${ALIAS}" />
          </uap3:AppExecutionAlias>
        </uap3:Extension>
        <desktop:Extension Category="windows.startupTask" Executable="pluto.exe" EntryPoint="Windows.FullTrustApplication">
          <desktop:StartupTask TaskId="${STARTUP_TASK}" Enabled="false" DisplayName="${xml(who.displayName)}" />
        </desktop:Extension>
      </Extensions>
    </Application>
  </Applications>
  <Capabilities>
    <rescap:Capability Name="runFullTrust" />
    <DeviceCapability Name="radios" />
  </Capabilities>
</Package>
`;
}

export function layOut({ exe, pictures, out, version, who, root = ROOT }) {
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty`);
  const conf = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8"));
  const put = (from, to) => { mkdirSync(dirname(join(out, to)), { recursive: true }); cpSync(from, join(out, to)); };
  put(exe, "pluto.exe");
  // The same files the installers carry, from the same list.
  for (const [from, to] of Object.entries(conf.bundle.resources)) put(join(root, "src-tauri", from), to);
  for (const name of PICTURES) put(join(pictures, name), `Assets/${name}`);
  writeFileSync(join(out, "AppxManifest.xml"), manifest({ version: version ?? conf.version, description: conf.bundle.shortDescription, who }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [exe, pictures, out, version] = process.argv.slice(2);
  if (!exe || !pictures || !out) { console.error("node scripts/store/package.mjs <pluto.exe> <pictures folder> <empty output folder> [version]"); process.exit(2); }
  const who = identity(process.env);
  layOut({ exe, pictures, out, version, who });
  console.log(`Laid out ${who.name} in ${out}`);
}
