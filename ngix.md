```ini
 server {

   location ~* \.(?:jpg|jpeg|gif|png|ico|xml)$ {
       expires           10m; // Bật chế độ cache expires
       add_header        Cache-Control "public"; // Caching cả cho proxy
   }
 

   location ~* \.(?:eot|woff|woff2|ttf|svg|otf) {
       expires           10m;  // Bật chế độ cache expires
       add_header        Cache-Control "public"; // Caching cả cho proxy
       add_header        Access-Control-Allow-Origin *;

       types     {font/opentype otf;}
       types     {application/vnd.ms-fontobject eot;}
       types     {font/truetype ttf;}
       types     {application/font-woff woff;}
       types     {font/x-woff woff2;}
   }
}
```