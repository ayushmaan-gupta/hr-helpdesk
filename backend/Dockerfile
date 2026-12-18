FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src ./src
RUN dotnet publish src/HelpDesk.Api/HelpDesk.Api.csproj -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /out .
ENV ASPNETCORE_URLS=http://+:8080
# Uploaded files live here, outside any web root.
VOLUME /app/storage
EXPOSE 8080
ENTRYPOINT ["dotnet", "HelpDesk.Api.dll"]
