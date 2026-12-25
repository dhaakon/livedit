# The built site as a preview, behind the same server settings as livedit.dhaakon.com. It
# holds a copy of the build, so what is being reviewed stays put until the image is made again:
#   npm run build:site
#   docker build -f deploy/preview.Dockerfile -t dhaakon/livedit-site:preview .
FROM nginx:1.27-alpine
COPY deploy/livedit.dhaakon.com.nginx /etc/nginx/conf.d/default.conf
COPY packages/site/dist /var/www/livedit.dhaakon.com
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD curl -fsS http://localhost/ -o /dev/null || exit 1
