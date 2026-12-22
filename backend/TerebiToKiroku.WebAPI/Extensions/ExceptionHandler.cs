using Microsoft.AspNetCore.Diagnostics;
using TerebiToKiroku.Domain.Exceptions;

namespace TerebiToKiroku.WebAPI.Extensions
{
    public class ExceptionHandler(ILogger<ExceptionHandler> logger) : IExceptionHandler
    {
        private readonly ILogger<ExceptionHandler> _logger = logger;

        public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
        {

            IResult result = exception switch
            {
                ValidationException validationException => Results.BadRequest(validationException.ValidationError),
                BusinessRuleValidationException businessRuleValidationException => Results.BadRequest(businessRuleValidationException.BrokenRule),
                _ => LogException(exception)
            };

            await result.ExecuteAsync(httpContext);

            return true;
        }

        private IResult LogException (Exception exception)
        {
            _logger.LogError(exception, "An unhandled exception occurred.");
            return Results.Problem(detail: exception.Message, statusCode: 500);
        }
    }
}

