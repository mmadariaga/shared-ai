# Azure Repos pull requests

Azure DevOps Services only; require the existing Azure CLI, azure-devops extension,
authentication and repository permission. A missing Azure CLI or azure-devops
extension is reported, never installed, and access failures change no credential or
global default. Ask only for missing organization, project or repository fields;
Azure DevOps Server addresses stop.

When recovery has no write-response identity, show the compatible candidate links and
ask the user to identify the actual created PR; pass its confirmed URL as `requestUrl` in the `recover` request.
Candidates and coincident titles prove nothing. Zero or multiple plausible matches
require clarification; never repeat the creation.
