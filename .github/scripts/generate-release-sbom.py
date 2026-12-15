#!/usr/bin/env python3
import hashlib, json, os, re, sys
from pathlib import Path

def spdx_id(value):
    return re.sub(r"[^A-Za-z0-9.-]+", "-", value).strip("-")

def package_record(name, version, package_type, source=""):
    package = {"SPDXID": f"SPDXRef-Package-{spdx_id(name + '-' + version)}", "name": name, "versionInfo": version, "downloadLocation": source or "NOASSERTION", "filesAnalyzed": False, "licenseConcluded": "NOASSERTION", "licenseDeclared": "NOASSERTION", "supplier": "NOASSERTION"}
    if package_type == "composer":
        package["externalRefs"] = [{"referenceCategory": "PACKAGE-MANAGER", "referenceType": "purl", "referenceLocator": f"pkg:composer/{name}@{version}"}]
    elif package_type == "npm":
        package["externalRefs"] = [{"referenceCategory": "PACKAGE-MANAGER", "referenceType": "purl", "referenceLocator": f"pkg:npm/{name}@{version}"}]
    return package

def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: generate-release-sbom.py <version> <output>")
    version, output = sys.argv[1], Path(sys.argv[2])
    packages = []
    if Path("composer.lock").exists():
        locked = json.loads(Path("composer.lock").read_text(encoding="utf-8-sig"))
        for item in locked.get("packages", []):
            packages.append(package_record(item["name"], item["version"], "composer", item.get("dist", {}).get("url", "")))
    if Path("package-lock.json").exists():
        locked = json.loads(Path("package-lock.json").read_text(encoding="utf-8-sig"))
        for path, item in locked.get("packages", {}).items():
            if path and "node_modules/" in path and item.get("version"):
                packages.append(package_record(path.rsplit("node_modules/", 1)[-1], str(item["version"]), "npm", item.get("resolved", "")))
    packages.sort(key=lambda item: item["SPDXID"])
    repository = os.environ.get("GITHUB_REPOSITORY", "mds-suite/plugin")
    sha = os.environ.get("GITHUB_SHA", "UNKNOWN")
    slug = Path.cwd().name
    root = package_record(slug, version, "root", os.environ.get("GITHUB_SERVER_URL", "https://github.com") + "/" + repository)
    root["licenseConcluded"] = root["licenseDeclared"] = "GPL-3.0-or-later"
    document = {"spdxVersion": "SPDX-2.3", "dataLicense": "CC0-1.0", "SPDXID": "SPDXRef-DOCUMENT", "name": f"{slug}-{version}", "documentNamespace": f"https://spdx.org/spdxdocs/{spdx_id(slug)}-{version}-{hashlib.sha256(sha.encode()).hexdigest()[:16]}", "creationInfo": {"created": os.environ.get("MDS_SBOM_CREATED", "1970-01-01T00:00:00Z"), "creators": ["Tool: MDS Release SBOM Generator"]}, "packages": [root] + packages, "relationships": [{"spdxElementId": "SPDXRef-DOCUMENT", "relationshipType": "DESCRIBES", "relatedSpdxElement": root["SPDXID"]}]}
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(document, indent=2, sort_keys=True) + "\n", encoding="utf-8")

if __name__ == "__main__":
    main()
