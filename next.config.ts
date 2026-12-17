import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // iMessage and other preview fetchers may identify as ordinary browsers.
  // Resolve dynamic share metadata in the document head before sending HTML.
  htmlLimitedBots: /.*/,
  async headers(){return [{source:'/share/:path*',headers:[
    {key:'Cache-Control',value:'private, no-store'},
    {key:'Referrer-Policy',value:'no-referrer'},
    {key:'X-Robots-Tag',value:'noindex, nofollow'},
    {key:'X-Frame-Options',value:'DENY'}
  ]}] }
};

export default nextConfig;
