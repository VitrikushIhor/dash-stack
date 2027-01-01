FROM mcr.microsoft.com/dotnet/sdk:10.0.404-alpine3.24 AS build
WORKDIR /source

COPY global.json Directory.Build.props Directory.Packages.props .editorconfig ./
COPY src/ src/
RUN dotnet publish src/DashStack.SocialChat.Api \
  --configuration Release \
  --output /app \
  -p:OpenApiGenerateDocumentsOnBuild=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-alpine3.24 AS runtime
# The image has no time zone data, and without it every time zone except UTC is unknown. The Alpine package also has
# older names that browsers still send, such as Europe/Kiev. Debian and Ubuntu keep those in tzdata-legacy.
RUN apk add --no-cache tzdata
WORKDIR /app
COPY --from=build /app .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "DashStack.SocialChat.Api.dll"]
