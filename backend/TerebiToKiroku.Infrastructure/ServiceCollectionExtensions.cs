using Microsoft.Extensions.DependencyInjection;
using TerebiToKiroku.Application.Interfaces;
using TerebiToKiroku.Infrastructure.Data;
using TerebiToKiroku.Infrastructure.Repositories;
using TerebiToKiroku.Infrastructure.Rules;

namespace TerebiToKiroku.Infrastructure
{
    public static class ServiceCollectionExtensions
    {
        public static IServiceCollection AddInfrastructure(this IServiceCollection services)
        {
            services.AddTransient<TerebiToKirokuConnectionFactory>();
            services.AddTransient<IVideoRepository, VideoRepository>();
            services.AddTransient<IWatchSessionRepository, WatchSessionRepository>();
            services.AddTransient<IVideoUniquenessChecker, VideoUniquenessChecker>();
            services.AddTransient<IVideoExistenceChecker, VideoExistenceChecker>();

            return services;
        }
    }
}
