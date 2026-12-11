class AgyContext < Formula
  desc "100% local read-only, zero-dependency Antigravity context observability CLI & MCP App"
  homepage "https://github.com/moxi9997/agy-context"
  url "https://github.com/moxi9997/agy-context/archive/refs/tags/v3.2.0.tar.gz"
  license "MIT"
  head "https://github.com/moxi9997/agy-context.git", branch: "main"

  depends_on "node"

  def install
    libexec.install %w[
      cli.mjs
      reader.mjs
      updater.mjs
      ui.html
      plugin.json
      package.json
      README.md
      LICENSE
      core
      mcp
      rules
      sidecars
    ]
    chmod 0755, libexec/"cli.mjs"
    bin.install_symlink libexec/"cli.mjs" => "agy-context"
  end

  test do
    assert_match "AGY Context CLI", shell_output("#{bin}/agy-context --help")
    assert_match version.to_s, shell_output("#{bin}/agy-context --version")
  end
end
