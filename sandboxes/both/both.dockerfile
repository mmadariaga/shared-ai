FROM docker/sandbox-templates:claude-code

ARG OPENSPEC_VERSION
ARG CODEGRAPH_VERSION
ARG OPENCODE_VERSION

USER root
RUN npm install -g "@opencode/cli@${OPENCODE_VERSION}" "@fission-ai/openspec@${OPENSPEC_VERSION}" "@colbymchenry/codegraph@${CODEGRAPH_VERSION}" \
 && npm cache clean --force
COPY --chmod=0755 sai-sandbox-check sai-opencode /usr/local/bin/
# Ahead of the npm directory on the PATH, so every `opencode` launch goes through sai-opencode.
RUN mkdir -p /usr/local/lib/sai/bin && ln -s /usr/local/bin/sai-opencode /usr/local/lib/sai/bin/opencode
ENV PATH="/usr/local/lib/sai/bin:${PATH}"
ENV SAI_SANDBOX_AGENTS="claude opencode"

USER agent
WORKDIR /home/agent/workspace
CMD ["claude", "--dangerously-skip-permissions"]
