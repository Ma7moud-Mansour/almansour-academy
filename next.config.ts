import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async redirects(){return [
    {source:"/programs/:path*",destination:"/courses",permanent:true},
    {source:"/months/:path*",destination:"/dashboard",permanent:false},
  ];},
  async headers(){
    const privateRobots={key:"X-Robots-Tag",value:"noindex, nofollow, noarchive"};
    return [{source:"/:path*",headers:[
      {key:"Strict-Transport-Security",value:"max-age=31536000; includeSubDomains"},
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"X-Frame-Options",value:"DENY"},
      {key:"Cross-Origin-Opener-Policy",value:"same-origin"},
      {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      {key:"Permissions-Policy",value:"camera=(), microphone=(), geolocation=(), payment=()"},
    ]},
    {source:"/api/:path*",headers:[privateRobots]},
    {source:"/control/:path*",headers:[privateRobots]},
    {source:"/dashboard",headers:[privateRobots]},
    {source:"/instructor",headers:[privateRobots]},
    {source:"/account",headers:[privateRobots]},
    {source:"/results",headers:[privateRobots]},
    {source:"/learn/:path*",headers:[privateRobots]},
    {source:"/signin",headers:[privateRobots]},
    {source:"/signup",headers:[privateRobots]},
    {source:"/forgot-password",headers:[privateRobots]},
    {source:"/reset-password",headers:[privateRobots]},
    {source:"/ambassadors/recruit/status",headers:[privateRobots]},
    {source:"/ambassadors/recruit/activate",headers:[privateRobots]},
    {source:"/status",headers:[privateRobots]},
    {source:"/activate",headers:[privateRobots]},
    ];
  },
};

export default nextConfig;
