FROM docker/sandbox-templates:claude-code

ARG OPENSPEC_VERSION
ARG CODEGRAPH_VERSION

USER root
RUN npm install -g "@fission-ai/openspec@${OPENSPEC_VERSION}" "@colbymchenry/codegraph@${CODEGRAPH_VERSION}" \
 && npm cache clean --force
COPY --chmod=0755 sai-sandbox-check /usr/local/bin/sai-sandbox-check
ENV SAI_SANDBOX_AGENTS=claude

USER agent
WORKDIR /home/agent/workspace
CMD ["claude", "--dangerously-skip-permissions"]
