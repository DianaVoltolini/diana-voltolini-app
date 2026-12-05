const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    return [
      { source: "/painel/assinatura/gerenciar", destination: "/painel/minha-assinatura", permanent: false },
      {
        source: "/torre/comercio-v2/materiais/:path*",
        destination: "/torre/biblioteca/materiais/:path*",
        permanent: false,
      },
    ];
  },
  // A landing permite PDF de 10 MB e capa de 5 MB no mesmo envio.
  experimental: {
    serverActions: {
      bodySizeLimit: "17mb",
    },
  },
};

export default nextConfig;
