import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers(){
    const scripts=process.env.NODE_ENV==="development"?"script-src 'self' 'unsafe-inline' 'unsafe-eval'":"script-src 'self' 'unsafe-inline'";
    const privateRobots={key:"X-Robots-Tag",value:"noindex, nofollow, noarchive"};
    return [{source:"/:path*",headers:[
      {key:"Content-Security-Policy",value:`default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: https:; media-src 'self' https:; frame-src https:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; ${scripts}; connect-src 'self' https://api.resend.com`},
      {key:"Strict-Transport-Security",value:"max-age=31536000; includeSubDomains"},
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"X-Frame-Options",value:"DENY"},
      {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=(), payment=()"},
    ]},
    {source:"/api/:path*",headers:[privateRobots]},
    {source:"/admin/:path*",headers:[privateRobots]},
    {source:"/dashboard",headers:[privateRobots]},
    {source:"/results",headers:[privateRobots]},
    {source:"/months/:path*",headers:[privateRobots]},
    {source:"/signin",headers:[privateRobots]},
    {source:"/signup",headers:[privateRobots]},
    ];
  },
};

export default nextConfig;
